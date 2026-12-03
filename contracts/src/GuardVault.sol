// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {WebAuthn} from "@openzeppelin/contracts/utils/cryptography/WebAuthn.sol";

interface AggregatorV3Interface {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

/// @title GuardVault — an AVAX vault that applies bank-style anti-fraud rules onchain
/// @notice The owner (hot wallet) sends funds. Risky sends are held back:
///         - first send to a new payee waits `newPayeeDelay` and can be cancelled;
///         - an address that looks like a trusted payee (same first and last 2 bytes) is rejected;
///         - sends above the daily USD limit (Chainlink AVAX/USD) need the guardian's approval;
///         - if the price feed is stale or broken, every send needs the guardian (fail-safe).
///         The guardian is a passkey (secp256r1 / WebAuthn), verified onchain through Avalanche's
///         secp256r1 precompile (ACP-204) via OpenZeppelin's P256 library.
///         A stolen owner key cannot change the guardian, raise limits or skip the delay.
contract GuardVault is ReentrancyGuard {
    enum Status {
        Pending,
        Executed,
        Cancelled
    }

    struct Transfer {
        address to;
        uint128 amount;
        uint64 executeAfter;
        bool needsGuardian;
        bool approved;
        Status status;
    }

    uint256 public constant MAX_PAYEES = 50;
    uint256 public constant USD_DECIMALS = 8; // daily limit and spent amounts use 8 decimals

    address public immutable owner;
    AggregatorV3Interface public immutable priceFeed;
    uint256 public immutable maxPriceAge;

    bytes32 public guardianX;
    bytes32 public guardianY;
    uint256 public guardianNonce;

    uint256 public dailyLimitUsd; // 8 decimals
    uint64 public newPayeeDelay; // seconds
    bool public frozen;

    uint256 public spentDay;
    uint256 public spentTodayUsd; // 8 decimals

    mapping(address => bool) public trusted;
    address[] internal _payees;
    Transfer[] internal _transfers;

    event Deposited(address indexed from, uint256 amount);
    event Sent(uint256 indexed id, address indexed to, uint256 amount, uint256 usdValue);
    event Queued(uint256 indexed id, address indexed to, uint256 amount, uint64 executeAfter, bool needsGuardian, string reason);
    event Cancelled(uint256 indexed id, bool byGuardian);
    event GuardianApproved(uint256 indexed id);
    event PayeeTrusted(address indexed payee, string label);
    event Frozen(bool byGuardian);
    event Unfrozen();
    event GuardianChanged(bytes32 x, bytes32 y);
    event LimitsChanged(uint256 dailyLimitUsd, uint64 newPayeeDelay);

    error NotOwner();
    error IsFrozen();
    error InvalidParams();
    error InsufficientBalance();
    error LookalikeAddress(address resembles);
    error NotPending();
    error TooEarly();
    error NeedsGuardian();
    error BadGuardianSignature();
    error TooManyPayees();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier notFrozen() {
        if (frozen) revert IsFrozen();
        _;
    }

    constructor(
        address owner_,
        bytes32 gx,
        bytes32 gy,
        uint256 dailyLimitUsd_,
        uint64 newPayeeDelay_,
        AggregatorV3Interface feed,
        uint256 maxPriceAge_
    ) payable {
        if (owner_ == address(0) || gx == 0 || gy == 0 || address(feed) == address(0)) revert InvalidParams();
        owner = owner_;
        guardianX = gx;
        guardianY = gy;
        dailyLimitUsd = dailyLimitUsd_;
        newPayeeDelay = newPayeeDelay_;
        priceFeed = feed;
        maxPriceAge = maxPriceAge_;
        if (msg.value > 0) emit Deposited(msg.sender, msg.value);
    }

    receive() external payable {
        emit Deposited(msg.sender, msg.value);
    }

    // ------------------------------------------------------------------ owner actions

    /// @notice Send AVAX. Goes out at once only if the payee is trusted and the amount fits the
    ///         daily limit; otherwise it is queued. Returns the transfer id.
    function send(address to, uint128 amount) external onlyOwner notFrozen nonReentrant returns (uint256 id) {
        if (to == address(0) || amount == 0) revert InvalidParams();
        if (amount > address(this).balance) revert InsufficientBalance();

        bool isTrusted = trusted[to];
        if (!isTrusted) {
            address twin = lookalikeOf(to);
            if (twin != address(0)) revert LookalikeAddress(twin);
        }

        (uint256 usd, bool priceOk) = usdValue(amount);
        bool overLimit = !priceOk || _spentToday() + usd > dailyLimitUsd;

        id = _transfers.length;
        if (isTrusted && !overLimit) {
            _transfers.push(Transfer(to, amount, uint64(block.timestamp), false, false, Status.Executed));
            _addSpent(usd);
            _pay(to, amount);
            emit Sent(id, to, amount, usd);
            return id;
        }

        uint64 after_ = isTrusted ? uint64(block.timestamp) : uint64(block.timestamp) + newPayeeDelay;
        _transfers.push(Transfer(to, amount, after_, overLimit, false, Status.Pending));
        string memory reason = !priceOk
            ? "price-feed-unavailable"
            : (overLimit ? (isTrusted ? "over-daily-limit" : "new-payee+over-daily-limit") : "new-payee");
        emit Queued(id, to, amount, after_, overLimit, reason);
    }

    /// @notice Execute a queued transfer after its delay (and guardian approval if needed).
    function execute(uint256 id) external onlyOwner notFrozen nonReentrant {
        Transfer storage t = _pending(id);
        if (block.timestamp < t.executeAfter) revert TooEarly();
        uint256 usd;
        if (!t.approved) {
            if (t.needsGuardian) revert NeedsGuardian();
            bool priceOk;
            (usd, priceOk) = usdValue(t.amount);
            if (!priceOk || _spentToday() + usd > dailyLimitUsd) revert NeedsGuardian();
        } else {
            (usd,) = usdValue(t.amount);
        }
        _execute(id, t, usd);
    }

    function cancel(uint256 id) external onlyOwner {
        Transfer storage t = _pending(id);
        t.status = Status.Cancelled;
        emit Cancelled(id, false);
    }

    /// @notice Panic button: the owner can freeze the vault; only the guardian can unfreeze it.
    function freeze() external onlyOwner {
        frozen = true;
        emit Frozen(false);
    }

    // ------------------------------------------------------------------ guardian actions (passkey)

    /// @notice Guardian approves a queued transfer: skips the delay and the daily limit, and sends.
    function guardianApprove(uint256 id, WebAuthn.WebAuthnAuth calldata auth) external notFrozen nonReentrant {
        Transfer storage t = _pending(id);
        _checkGuardian(keccak256(abi.encode("APPROVE", id)), auth);
        t.approved = true;
        emit GuardianApproved(id);
        (uint256 usd,) = usdValue(t.amount);
        _execute(id, t, usd);
    }

    function guardianCancel(uint256 id, WebAuthn.WebAuthnAuth calldata auth) external {
        Transfer storage t = _pending(id);
        _checkGuardian(keccak256(abi.encode("CANCEL", id)), auth);
        t.status = Status.Cancelled;
        emit Cancelled(id, true);
    }

    function guardianFreeze(WebAuthn.WebAuthnAuth calldata auth) external {
        _checkGuardian(keccak256(abi.encode("FREEZE")), auth);
        frozen = true;
        emit Frozen(true);
    }

    function guardianUnfreeze(WebAuthn.WebAuthnAuth calldata auth) external {
        _checkGuardian(keccak256(abi.encode("UNFREEZE")), auth);
        frozen = false;
        emit Unfrozen();
    }

    /// @notice Add a payee to the trusted address book right away (no first-send delay).
    function guardianAddPayee(address payee, string calldata label, WebAuthn.WebAuthnAuth calldata auth) external {
        _checkGuardian(keccak256(abi.encode("ADD_PAYEE", payee)), auth);
        if (payee == address(0)) revert InvalidParams();
        if (!trusted[payee]) {
            address twin = lookalikeOf(payee);
            if (twin != address(0)) revert LookalikeAddress(twin);
            _trust(payee, label);
        }
    }

    function guardianSetLimits(uint256 dailyLimitUsd_, uint64 newPayeeDelay_, WebAuthn.WebAuthnAuth calldata auth)
        external
    {
        _checkGuardian(keccak256(abi.encode("SET_LIMITS", dailyLimitUsd_, newPayeeDelay_)), auth);
        dailyLimitUsd = dailyLimitUsd_;
        newPayeeDelay = newPayeeDelay_;
        emit LimitsChanged(dailyLimitUsd_, newPayeeDelay_);
    }

    function guardianRotate(bytes32 x, bytes32 y, WebAuthn.WebAuthnAuth calldata auth) external {
        if (x == 0 || y == 0) revert InvalidParams();
        _checkGuardian(keccak256(abi.encode("ROTATE", x, y)), auth);
        guardianX = x;
        guardianY = y;
        emit GuardianChanged(x, y);
    }

    // ------------------------------------------------------------------ views

    /// @notice The 32-byte WebAuthn challenge the guardian must sign for an action.
    ///         Binds the action to this vault, this chain and the current nonce (no replay).
    function challengeFor(bytes32 actionHash) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), block.chainid, guardianNonce, actionHash));
    }

    /// @notice A trusted payee whose first 2 and last 2 bytes equal `a`'s (address-poisoning
    ///         pattern), or address(0) if none.
    function lookalikeOf(address a) public view returns (address) {
        uint160 v = uint160(a);
        uint160 head = v >> 144;
        uint160 tail = v & 0xffff;
        for (uint256 i; i < _payees.length; ++i) {
            uint160 p = uint160(_payees[i]);
            if (p != v && (p >> 144) == head && (p & 0xffff) == tail) return _payees[i];
        }
        return address(0);
    }

    /// @notice USD value (8 decimals) of `amount` wei of AVAX; ok=false if the feed is stale/broken.
    function usdValue(uint256 amount) public view returns (uint256 usd, bool ok) {
        try priceFeed.latestRoundData() returns (uint80, int256 answer, uint256, uint256 updatedAt, uint80) {
            if (answer <= 0 || updatedAt == 0 || block.timestamp - updatedAt > maxPriceAge) return (0, false);
            uint8 dec = priceFeed.decimals();
            // amount (18 dec) * price (dec) -> 8 dec
            usd = (amount * uint256(answer) * 10 ** USD_DECIMALS) / (10 ** (18 + uint256(dec)));
            return (usd, true);
        } catch {
            return (0, false);
        }
    }

    function spentToday() external view returns (uint256) {
        return _spentToday();
    }

    function payees() external view returns (address[] memory) {
        return _payees;
    }

    function transferCount() external view returns (uint256) {
        return _transfers.length;
    }

    function getTransfer(uint256 id) external view returns (Transfer memory) {
        return _transfers[id];
    }

    // ------------------------------------------------------------------ internal

    function _checkGuardian(bytes32 actionHash, WebAuthn.WebAuthnAuth calldata auth) internal {
        bytes memory challenge = abi.encodePacked(challengeFor(actionHash));
        if (!WebAuthn.verify(challenge, auth, guardianX, guardianY, true)) revert BadGuardianSignature();
        ++guardianNonce;
    }

    function _pending(uint256 id) internal view returns (Transfer storage t) {
        if (id >= _transfers.length) revert NotPending();
        t = _transfers[id];
        if (t.status != Status.Pending) revert NotPending();
    }

    function _execute(uint256 id, Transfer storage t, uint256 usd) internal {
        if (t.amount > address(this).balance) revert InsufficientBalance();
        t.status = Status.Executed;
        _addSpent(usd);
        if (!trusted[t.to]) _trust(t.to, "");
        _pay(t.to, t.amount);
        emit Sent(id, t.to, t.amount, usd);
    }

    function _trust(address payee, string memory label) internal {
        if (_payees.length >= MAX_PAYEES) revert TooManyPayees();
        trusted[payee] = true;
        _payees.push(payee);
        emit PayeeTrusted(payee, label);
    }

    function _spentToday() internal view returns (uint256) {
        return spentDay == block.timestamp / 1 days ? spentTodayUsd : 0;
    }

    function _addSpent(uint256 usd) internal {
        uint256 today = block.timestamp / 1 days;
        if (spentDay != today) {
            spentDay = today;
            spentTodayUsd = 0;
        }
        spentTodayUsd += usd;
    }

    function _pay(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}

/// @title GuardVaultFactory — deploys one GuardVault per user
contract GuardVaultFactory {
    AggregatorV3Interface public immutable priceFeed;
    uint256 public immutable maxPriceAge;
    mapping(address => address[]) internal _vaults;

    event VaultCreated(address indexed owner, address vault, bytes32 guardianX, bytes32 guardianY);

    constructor(AggregatorV3Interface feed, uint256 maxPriceAge_) {
        priceFeed = feed;
        maxPriceAge = maxPriceAge_;
    }

    function createVault(bytes32 gx, bytes32 gy, uint256 dailyLimitUsd, uint64 newPayeeDelay)
        external
        payable
        returns (GuardVault vault)
    {
        vault = new GuardVault{value: msg.value}(msg.sender, gx, gy, dailyLimitUsd, newPayeeDelay, priceFeed, maxPriceAge);
        _vaults[msg.sender].push(address(vault));
        emit VaultCreated(msg.sender, address(vault), gx, gy);
    }

    function vaultsOf(address user) external view returns (address[] memory) {
        return _vaults[user];
    }
}
