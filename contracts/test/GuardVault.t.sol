// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {GuardVault, GuardVaultFactory, AggregatorV3Interface} from "../src/GuardVault.sol";
import {WebAuthn} from "@openzeppelin/contracts/utils/cryptography/WebAuthn.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

contract MockFeed is AggregatorV3Interface {
    int256 public price = 20e8; // 1 AVAX = $20
    uint256 public updatedAt;
    bool public broken;

    constructor() {
        updatedAt = block.timestamp;
    }

    function set(int256 p, uint256 t) external {
        price = p;
        updatedAt = t;
    }

    function breakIt() external {
        broken = true;
    }

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!broken, "broken");
        return (1, price, updatedAt, updatedAt, 1);
    }
}

contract Rejecter {
    receive() external payable {
        revert("no");
    }
}

contract GuardVaultTest is Test {
    uint256 constant P256_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551;
    uint256 constant GUARDIAN_PK = 0xA11CE5EC2E7;
    uint256 constant ATTACKER_PK = 0xBAD;

    GuardVaultFactory factory;
    GuardVault vault;
    MockFeed feed;
    bytes32 gx;
    bytes32 gy;

    address user = makeAddr("user");
    address mom = makeAddr("mom");
    address scammer = makeAddr("scammer");

    uint256 constant LIMIT = 500e8; // $500 / day
    uint64 constant DELAY = 2 minutes;

    function setUp() public {
        vm.warp(1_800_000_000);
        feed = new MockFeed();
        factory = new GuardVaultFactory(feed, 1 days);
        (uint256 x, uint256 y) = vm.publicKeyP256(GUARDIAN_PK);
        gx = bytes32(x);
        gy = bytes32(y);
        vm.deal(user, 1_000 ether);
        vm.prank(user);
        vault = factory.createVault{value: 100 ether}(gx, gy, LIMIT, DELAY);
    }

    // ---------------------------------------------------------------- helpers

    function _auth(uint256 pk, bytes32 actionHash) internal view returns (WebAuthn.WebAuthnAuth memory a) {
        bytes32 challenge = vault.challengeFor(actionHash);
        string memory clientDataJSON = string.concat(
            '{"type":"webauthn.get","challenge":"',
            Base64.encodeURL(abi.encodePacked(challenge)),
            '","origin":"https://guardvault.example"}'
        );
        bytes memory authData = abi.encodePacked(sha256("guardvault.example"), bytes1(0x05), uint32(1));
        bytes32 digest = sha256(abi.encodePacked(authData, sha256(bytes(clientDataJSON))));
        (bytes32 r, bytes32 s) = vm.signP256(pk, digest);
        if (uint256(s) > P256_N / 2) s = bytes32(P256_N - uint256(s));
        a = WebAuthn.WebAuthnAuth({
            r: r, s: s, challengeIndex: 23, typeIndex: 1, authenticatorData: authData, clientDataJSON: clientDataJSON
        });
    }

    function _trustMom() internal {
        vm.prank(user);
        uint256 id = vault.send(mom, 1 ether);
        vm.warp(block.timestamp + DELAY);
        vm.prank(user);
        vault.execute(id);
        feed.set(20e8, block.timestamp);
    }

    /// Same first 2 and last 2 bytes as `a`, different middle.
    function _twin(address a) internal pure returns (address) {
        return address(uint160(a) ^ (uint160(0xdead) << 64));
    }

    // ---------------------------------------------------------------- rule 1: new payee delay

    function test_NewPayeeIsQueued_ThenExecutedAfterDelay_AndTrusted() public {
        vm.prank(user);
        uint256 id = vault.send(mom, 1 ether);
        GuardVault.Transfer memory t = vault.getTransfer(id);
        assertEq(uint8(t.status), uint8(GuardVault.Status.Pending));
        assertEq(mom.balance, 0);

        vm.prank(user);
        vm.expectRevert(GuardVault.TooEarly.selector);
        vault.execute(id);

        vm.warp(block.timestamp + DELAY);
        feed.set(20e8, block.timestamp);
        vm.prank(user);
        vault.execute(id);
        assertEq(mom.balance, 1 ether);
        assertTrue(vault.trusted(mom));
    }

    function test_TrustedPayeeUnderLimit_SentImmediately() public {
        _trustMom();
        vm.prank(user);
        vault.send(mom, 5 ether); // $100
        assertEq(mom.balance, 6 ether);
    }

    function test_ScamTransferCancelledDuringDelay() public {
        vm.prank(user);
        uint256 id = vault.send(scammer, 10 ether);
        vm.prank(user);
        vault.cancel(id);
        vm.warp(block.timestamp + DELAY);
        vm.prank(user);
        vm.expectRevert(GuardVault.NotPending.selector);
        vault.execute(id);
        assertEq(scammer.balance, 0);
    }

    // ---------------------------------------------------------------- rule 2: address poisoning

    function test_LookalikeAddressRejected() public {
        _trustMom();
        address fake = _twin(mom);
        assertTrue(fake != mom);
        vm.prank(user);
        vm.expectRevert(abi.encodeWithSelector(GuardVault.LookalikeAddress.selector, mom));
        vault.send(fake, 1 ether);
    }

    function test_LookalikeCannotBeAddedByGuardianEither() public {
        _trustMom();
        address fake = _twin(mom);
        WebAuthn.WebAuthnAuth memory a = _auth(GUARDIAN_PK, keccak256(abi.encode("ADD_PAYEE", fake)));
        vm.expectRevert(abi.encodeWithSelector(GuardVault.LookalikeAddress.selector, mom));
        vault.guardianAddPayee(fake, "fake", a);
    }

    // ---------------------------------------------------------------- rule 3: daily limit + guardian

    function test_OverDailyLimit_NeedsGuardian() public {
        _trustMom();
        vm.prank(user);
        uint256 id = vault.send(mom, 30 ether); // $600 > $500
        assertTrue(vault.getTransfer(id).needsGuardian);
        vm.prank(user);
        vm.expectRevert(GuardVault.NeedsGuardian.selector);
        vault.execute(id);

        vault.guardianApprove(id, _auth(GUARDIAN_PK, keccak256(abi.encode("APPROVE", id))));
        assertEq(mom.balance, 31 ether);
        assertEq(vault.guardianNonce(), 1);
    }

    function test_LimitAccumulatesOverTheDay_AndResets() public {
        _trustMom();
        vm.startPrank(user);
        vault.send(mom, 20 ether); // $400
        uint256 id = vault.send(mom, 6 ether); // +$120 = $540 > $500 -> queued
        vm.stopPrank();
        assertEq(uint8(vault.getTransfer(id).status), uint8(GuardVault.Status.Pending));

        vm.warp(block.timestamp + 1 days);
        feed.set(20e8, block.timestamp);
        vm.prank(user);
        vault.send(mom, 6 ether); // new day, fine
        assertEq(mom.balance, 27 ether);
    }

    function test_StalePrice_FailsSafe_NeedsGuardian() public {
        _trustMom();
        vm.warp(block.timestamp + 2 days); // feed now stale
        vm.prank(user);
        uint256 id = vault.send(mom, 1 ether);
        assertTrue(vault.getTransfer(id).needsGuardian);
    }

    function test_BrokenFeed_FailsSafe() public {
        _trustMom();
        feed.breakIt();
        vm.prank(user);
        uint256 id = vault.send(mom, 1 ether);
        assertTrue(vault.getTransfer(id).needsGuardian);
    }

    // ---------------------------------------------------------------- guardian signature security

    function test_RevertWhen_WrongPasskeySigns() public {
        _trustMom();
        vm.prank(user);
        uint256 id = vault.send(mom, 30 ether);
        WebAuthn.WebAuthnAuth memory a = _auth(ATTACKER_PK, keccak256(abi.encode("APPROVE", id)));
        vm.expectRevert(GuardVault.BadGuardianSignature.selector);
        vault.guardianApprove(id, a);
    }

    function test_RevertWhen_SignatureReplayed() public {
        _trustMom();
        vm.startPrank(user);
        uint256 id1 = vault.send(mom, 30 ether);
        vm.stopPrank();
        WebAuthn.WebAuthnAuth memory a = _auth(GUARDIAN_PK, keccak256(abi.encode("FREEZE")));
        vault.guardianFreeze(a);
        vault.guardianUnfreeze(_auth(GUARDIAN_PK, keccak256(abi.encode("UNFREEZE"))));
        // replaying the old freeze signature fails: nonce moved on
        vm.expectRevert(GuardVault.BadGuardianSignature.selector);
        vault.guardianFreeze(a);
        id1;
    }

    function test_RevertWhen_SignatureForOtherAction() public {
        _trustMom();
        vm.prank(user);
        uint256 id = vault.send(mom, 30 ether);
        // signature approves id+1, used for id
        WebAuthn.WebAuthnAuth memory a = _auth(GUARDIAN_PK, keccak256(abi.encode("APPROVE", id + 1)));
        vm.expectRevert(GuardVault.BadGuardianSignature.selector);
        vault.guardianApprove(id, a);
    }

    function test_RevertWhen_UserNotVerified() public {
        _trustMom();
        vm.prank(user);
        uint256 id = vault.send(mom, 30 ether);
        WebAuthn.WebAuthnAuth memory a = _auth(GUARDIAN_PK, keccak256(abi.encode("APPROVE", id)));
        // flip flags to UP only (0x01): no biometric/PIN -> rejected
        bytes memory ad = a.authenticatorData;
        ad[32] = 0x01;
        a.authenticatorData = ad;
        vm.expectRevert(GuardVault.BadGuardianSignature.selector);
        vault.guardianApprove(id, a);
    }

    // ---------------------------------------------------------------- stolen owner key scenario

    function test_StolenKey_AttackerCannotDrainQuickly() public {
        _trustMom();
        // attacker has the owner key: new address -> delay; large amount -> guardian
        vm.prank(user);
        uint256 id = vault.send(scammer, 99 ether);
        assertTrue(vault.getTransfer(id).needsGuardian);
        // real user notices, guardian freezes from another device
        vault.guardianFreeze(_auth(GUARDIAN_PK, keccak256(abi.encode("FREEZE"))));
        vm.warp(block.timestamp + DELAY);
        vm.prank(user);
        vm.expectRevert(GuardVault.IsFrozen.selector);
        vault.execute(id);
        vm.prank(user);
        vm.expectRevert(GuardVault.IsFrozen.selector);
        vault.send(mom, 1 ether);
        assertEq(address(vault).balance, 99 ether);
    }

    function test_OwnerCanFreezeButNotUnfreeze() public {
        vm.prank(user);
        vault.freeze();
        assertTrue(vault.frozen());
        vault.guardianUnfreeze(_auth(GUARDIAN_PK, keccak256(abi.encode("UNFREEZE"))));
        assertFalse(vault.frozen());
    }

    function test_GuardianCancel() public {
        vm.prank(user);
        uint256 id = vault.send(scammer, 1 ether);
        vault.guardianCancel(id, _auth(GUARDIAN_PK, keccak256(abi.encode("CANCEL", id))));
        assertEq(uint8(vault.getTransfer(id).status), uint8(GuardVault.Status.Cancelled));
    }

    function test_GuardianAddsPayee_NoDelay() public {
        vault.guardianAddPayee(mom, "Annem", _auth(GUARDIAN_PK, keccak256(abi.encode("ADD_PAYEE", mom))));
        vm.prank(user);
        vault.send(mom, 1 ether);
        assertEq(mom.balance, 1 ether);
    }

    function test_GuardianRotate_OldKeyStopsWorking() public {
        uint256 newPk = 0x5EC0D;
        (uint256 x, uint256 y) = vm.publicKeyP256(newPk);
        vault.guardianRotate(
            bytes32(x), bytes32(y), _auth(GUARDIAN_PK, keccak256(abi.encode("ROTATE", bytes32(x), bytes32(y))))
        );
        WebAuthn.WebAuthnAuth memory old = _auth(GUARDIAN_PK, keccak256(abi.encode("FREEZE")));
        vm.expectRevert(GuardVault.BadGuardianSignature.selector);
        vault.guardianFreeze(old);
        vault.guardianFreeze(_auth(newPk, keccak256(abi.encode("FREEZE"))));
        assertTrue(vault.frozen());
    }

    function test_GuardianSetLimits() public {
        vault.guardianSetLimits(1000e8, 1 hours, _auth(GUARDIAN_PK, keccak256(abi.encode("SET_LIMITS", 1000e8, uint64(1 hours)))));
        assertEq(vault.dailyLimitUsd(), 1000e8);
        assertEq(vault.newPayeeDelay(), 1 hours);
    }

    // ---------------------------------------------------------------- access + edge cases

    function test_RevertWhen_NotOwner() public {
        vm.prank(scammer);
        vm.expectRevert(GuardVault.NotOwner.selector);
        vault.send(scammer, 1 ether);
        vm.prank(scammer);
        vm.expectRevert(GuardVault.NotOwner.selector);
        vault.freeze();
    }

    function test_RevertWhen_InsufficientBalance() public {
        vm.prank(user);
        vm.expectRevert(GuardVault.InsufficientBalance.selector);
        vault.send(mom, 101 ether);
    }

    function test_RevertWhen_PayeeRejectsFunds() public {
        Rejecter rj = new Rejecter();
        vm.prank(user);
        uint256 id = vault.send(address(rj), 1 ether);
        vm.warp(block.timestamp + DELAY);
        feed.set(20e8, block.timestamp);
        vm.prank(user);
        vm.expectRevert(GuardVault.TransferFailed.selector);
        vault.execute(id);
    }

    function test_FactoryTracksVaults() public view {
        assertEq(factory.vaultsOf(user)[0], address(vault));
        assertEq(address(vault).balance, 100 ether);
        assertEq(vault.owner(), user);
    }

    function test_UsdValue() public view {
        (uint256 usd, bool ok) = vault.usdValue(1 ether);
        assertTrue(ok);
        assertEq(usd, 20e8);
    }

    function testFuzz_TwinDetection(address a) public {
        vm.assume(a != address(0) && uint160(a) > 0xffff);
        vault.guardianAddPayee(a, "x", _auth(GUARDIAN_PK, keccak256(abi.encode("ADD_PAYEE", a))));
        assertEq(vault.lookalikeOf(_twin(a)), a);
        assertEq(vault.lookalikeOf(a), address(0));
    }
}
