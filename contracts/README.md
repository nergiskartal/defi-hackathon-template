# contracts/

Foundry project for **GuardVault**: an AVAX vault that applies bank-style anti-fraud rules on chain.

## What it does

`src/GuardVault.sol` holds two contracts:

- **`GuardVault`**: one vault per user. The owner (a normal wallet) sends AVAX, and risky sends are held back:
  1. The first send to a new payee waits `newPayeeDelay` and can be cancelled in the meantime.
  2. An address that looks like a trusted payee (same first 2 and last 2 bytes, the address-poisoning pattern) is rejected.
  3. Sends above the daily USD limit, priced with Chainlink AVAX/USD, need the guardian's approval. If the feed is stale or broken, every send needs the guardian.
  4. The owner can freeze the vault; only the guardian can unfreeze it.

  The guardian is a passkey (WebAuthn, secp256r1) on the user's second device. Its signatures are checked on chain by OpenZeppelin's `WebAuthn` library, which uses Avalanche's secp256r1 precompile (ACP-204). A stolen owner key cannot change the guardian, raise the limits or skip the delay.
- **`GuardVaultFactory`**: deploys a `GuardVault` for each user and keeps track of them (`vaultsOf`).

## Install and test

```bash
forge install foundry-rs/forge-std OpenZeppelin/openzeppelin-contracts@v5.5.0 --no-git
forge test
```

`lib/` is not committed; the first line fetches it. `forge test` runs 25 tests in `test/GuardVault.t.sol`.

## Deploy to Fuji

Set `PRIVATE_KEY` and `PRICE_FEED` in the repository's `.env` (see `.env.example`), then from this folder:

```bash
set -a && source ../.env && set +a
forge script script/Deploy.s.sol --rpc-url fuji --broadcast --verify
```

The script deploys `GuardVaultFactory` and prints its address. Add every deployed contract to README section 3.1 and to `hackathon.json` → `deployments`.
