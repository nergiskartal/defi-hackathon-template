# GuardVault

**An AVAX vault that puts bank-style anti-fraud rules on chain (new-payee delay, address-poisoning block, USD daily limit, freeze), with a passkey on a second device as guardian, for people who hold crypto but are not crypto experts.**

<!-- Optional: a logo or a hero screenshot. Put images in docs/assets/. -->
[![GuardVault demo video](https://img.youtube.com/vi/5c2Uc3kvQFk/hqdefault.jpg)](https://youtu.be/5c2Uc3kvQFk)

---

## 1. At a glance

<!-- The jury reads this table first. Every row is required unless it says optional. Use full URLs. -->

| | |
|---|---|
| **Event** | DeFi Hackathon · 4Vision × Team1 Türkiye · 2–5 Dec 2026 · Arkhaus İstanbul |
| **Challenge / track** | DeFi Infrastructure & Risk (main), Payments & Stablecoins |
| **Short description** | Crypto users lose money to scams that a bank would stop: payments to a brand-new payee, poisoned lookalike addresses, sudden large withdrawals from a stolen wallet. GuardVault is a non-custodial vault on Avalanche that enforces those rules in the contract itself: the first payment to a new payee waits and can be cancelled, lookalike addresses are rejected, spending over a USD daily limit (Chainlink AVAX/USD) needs the guardian, and the vault can be frozen. The guardian is a passkey (Face ID / fingerprint) on a second device, verified on chain with Avalanche's secp256r1 precompile, so no second wallet or seed phrase is needed. |
| **Repository** | https://github.com/nergiskartal/defi-hackathon-template-2 |
| **Live demo** | https://guardvault-delta.vercel.app |
| **Demo video** | https://youtu.be/5c2Uc3kvQFk (2:03) |
| **Pitch deck** | N/A (the README and the demo video cover the pitch) |
| **Network** | Avalanche Fuji (43113) |
| **L1 bonus claimed** | No |
| **Tech stack** | Solidity 0.8.28, Foundry, OpenZeppelin 5.5 (WebAuthn/P256), Chainlink AVAX/USD, Avalanche secp256r1 precompile (ACP-204), Vite + React, wagmi, viem, ox, Vercel Functions (relayer) |
| **Team** | [Nergis Kartal](#14-team) |
| **Status** | Working end to end on Fuji; nothing mocked |

## 2. Event partner technologies

<!--
Avalanche is the partner of this event, and Avalanche Integration is 20% of
the score. Describe the feature that relies on it, not just "we deployed on
Avalanche". A project that would work the same on any EVM chain scores in the
middle; that is fine if it is true. DT Cloud and Boundless support the event;
list them if you used them.
-->

**Partner(s) of this event:** Avalanche (main). DT Cloud and Boundless (supporters).

**Did you use the partner's products?** Yes.

**What Avalanche does in this product:** The guardian is a phone/laptop passkey, and passkeys sign with P-256 (secp256r1), not the secp256k1 curve Ethereum accounts use. Avalanche C-Chain has a native secp256r1 verification precompile (ACP-204, address `0x…0100`), so the vault checks the passkey's WebAuthn signature on chain for about 7,250 gas. That is what makes a biometric guardian practical: approving, freezing and unfreezing cost about 55–130k gas in total on Fuji (measured below). Everything else runs on C-Chain too: the vaults, the factory and the Chainlink AVAX/USD feed that prices the daily limit.

**What you would lose on another EVM chain:** On a chain without a P-256 precompile the same contract falls back to verifying the signature in Solidity: about 240,800 gas instead of ~7,250 for the check alone, and `guardianApprove` goes from ~102k to ~360k execution gas (measured below). The passkey guardian would still work, but every guardian action would be several times more expensive, which hurts exactly the emergency actions (freeze) that must be cheap and fast.

| Partner | Product | What it does in your project | How central is it? |
|---|---|---|---|
| Avalanche | C-Chain (Fuji) with the secp256r1 precompile (ACP-204) | On-chain verification of the guardian passkey's WebAuthn signature in every guardian action | Core (the guardian design depends on cheap P-256 verification) |
| Avalanche | C-Chain (Fuji): contracts, Chainlink AVAX/USD on Fuji | Vaults, factory and the USD daily limit | Core |
| Avalanche | Builder Console faucet, Avalanche MCP server | Test AVAX; docs, ACP and onchain lookups during development | Supporting |
| DT Cloud, Boundless | Not used | We had no off-chain compute or proving need; the relayer runs on Vercel | N/A |

**Bonus tasks attempted:** None.

**Measured: guardian passkey check with and without Avalanche's secp256r1 precompile.** GuardVault verifies the guardian's WebAuthn signature with OpenZeppelin `WebAuthn` → `P256.verify`, which uses the P-256 precompile at `0x…0100` when the chain has it (Avalanche C-Chain, ACP-204) and otherwise falls back to verifying in Solidity.

| | Gas | How it was measured |
|---|---|---|
| `guardianApprove` on Fuji, live demo (precompile) | **128,126** total, **101,838** execution | [tx 0x4ee84305…](https://testnet.snowtrace.io/tx/0x4ee843058b0b6c33ba4e20e877d83beb999c36e19fc6da20d8491f8e2ee63e6c) receipt; execution = total − 21,000 − 5,288 calldata |
| `guardianApprove` in the Foundry tests (no precompile in the local EVM → Solidity fallback) | **359,622** execution | `forge test --mt test_OverDailyLimit_NeedsGuardian --gas-report` |
| P-256 verification alone, Avalanche precompile on Fuji | ~**7,250** | `eth_estimateGas` of a valid 160-byte call to `0x…0100`, minus 21,000 and calldata |
| P-256 verification alone, OpenZeppelin `P256.verifySolidity` | ~**240,800** | `gasleft()` around the call in a local Foundry test |

On Fuji the same approval costs about 3.5× less execution gas (~258k less), almost all of it the signature check (~33× cheaper with the precompile). Other guardian actions in the tests (unfreeze ~309k, add payee ~379k, freeze ~299k) carry the same ~234k saving on Avalanche. The test and Fuji numbers are not from identical storage states (cold vs. warm slots differ), so compare the P-256 rows for the precompile's effect.

## 3. Onchain deployments

<!--
Every contract the product uses and every transaction the demo shows, also
listed in hackathon.json. scripts/check-submission.mjs checks each address for
code, each deploy transaction for its date, each demo transaction for success,
and the explorer for verified source. If your project deploys nothing, write
"N/A" and one line on why (expect a low Avalanche Integration score).
-->

### 3.1 Contracts

| Network | Contract / purpose | Address | Explorer link | Verified source |
|---|---|---|---|---|
| Avalanche Fuji (43113) | `GuardVaultFactory`: deploys one `GuardVault` per user and tracks them; holds the Chainlink AVAX/USD feed (`0x5498BB86BC934c8D34FDA08E81D444153d0D06aD`) and max price age (86400 s) every vault uses | `0xF8b10481BC9Ef97D252cBe5f0835258b27DAA96E` | [Snowtrace](https://testnet.snowtrace.io/address/0xF8b10481BC9Ef97D252cBe5f0835258b27DAA96E) · [deploy tx](https://testnet.snowtrace.io/tx/0x84e635d414bcaab0b0d208cd62e13e9bed8ce0c4b54056cf8eb29ef3ff3a863b) | Yes |
| Avalanche Fuji (43113) | `GuardVault` (demo vault): created by the factory from the live site; owner `0x397344c8ddCBa681B66396161CD012eFA65F2893`, guardian is a passkey | `0xF0be1aA943B16201fc9FfE0972363EfEBEa2911d` | [Snowtrace](https://testnet.snowtrace.io/address/0xF0be1aA943B16201fc9FfE0972363EfEBEa2911d) · [created in](https://testnet.snowtrace.io/tx/0xf2fead2556a7ab4d4b368e85045a63c2d57e608947c06e061238e4de8bdaff67) (factory call, so the tx's `to` is the factory) | Yes |
| Avalanche Fuji (43113) | Relayer wallet (an EOA, not a contract): pays the gas for guardian actions sent through `/api/relay`; its key exists only as a Vercel secret | `0x520AC0F0bBd8959320239c63C2e95d4C09c8b344` | [Snowtrace](https://testnet.snowtrace.io/address/0x520AC0F0bBd8959320239c63C2e95d4C09c8b344) | N/A (EOA) |

### 3.2 Transactions the demo shows

| What happens | Network | Explorer link |
|---|---|---|
| User opens a vault from the live site: guardian passkey created on a second device, $0.50 daily limit, 120 s new-payee delay, 0.15 AVAX first deposit (`GuardVaultFactory.createVault`) | Avalanche Fuji (43113) | [0xf2fead25…aff67](https://testnet.snowtrace.io/tx/0xf2fead2556a7ab4d4b368e85045a63c2d57e608947c06e061238e4de8bdaff67) |
| Rule 1: first send of 0.05 AVAX to a new payee is held: `send` emits `Queued` (id 0, reason `new-payee`, executable after 120 s) and no AVAX leaves the vault | Avalanche Fuji (43113) | [0x13342e4d…7df55](https://testnet.snowtrace.io/tx/0x13342e4d234325e71461ae94a104e777015ad22859144c2c0a015e1ba317df55) |
| After the delay the owner presses "Şimdi gönder": `execute(0)` pays 0.05 AVAX ($0.299), the payee becomes trusted (`PayeeTrusted`, `Sent`) | Avalanche Fuji (43113) | [0xe361d456…bf7c](https://testnet.snowtrace.io/tx/0xe361d456d0414c81f1ae5ca9c4554146a6eee701809a1a5e0cec94868b6fbf7c) |
| Rule 3: a second 0.05 AVAX to the now-trusted payee would bring today's total to ~$0.60, over the $0.50 limit: `send` emits `Queued` (id 1, reason `over-daily-limit`, `needsGuardian: true`) | Avalanche Fuji (43113) | [0x6de06ccb…5bae](https://testnet.snowtrace.io/tx/0x6de06ccb01a9bddfa9466c6ffe39bece29fac0ec3fd844fb2e673db630085bae) |
| Guardian approval: the passkey on the second device signs the vault's challenge, `guardianApprove(1, auth)` is verified on chain through the secp256r1 precompile and pays 0.05 AVAX (`GuardianApproved`, `Sent`) | Avalanche Fuji (43113) | [0x4ee84305…3e6c](https://testnet.snowtrace.io/tx/0x4ee843058b0b6c33ba4e20e877d83beb999c36e19fc6da20d8491f8e2ee63e6c) |
| Rule 4, stolen-wallet scenario, no wallet involved: on the "Acil durum" tab the passkey signs `FREEZE` and the relayer (`0x520AC0F0bBd8959320239c63C2e95d4C09c8b344`) sends `guardianFreeze(auth)`, which the vault verifies on chain (`Frozen(true)`; 54,690 gas, paid by the relayer) | Avalanche Fuji (43113) | [0xc15972ca…9af2](https://testnet.snowtrace.io/tx/0xc15972ca6d812df95206b876819197fb2b021e599a00427cc5ee3179c5579af2) |
| Only the guardian can unfreeze: the passkey signs `UNFREEZE` and the relayer sends `guardianUnfreeze(auth)` (`Unfrozen`; 57,206 gas, paid by the relayer) | Avalanche Fuji (43113) | [0x2fe31752…0d7a](https://testnet.snowtrace.io/tx/0x2fe31752e2222ea007f4c41168c2065af4a742daa582a751f1e2ca610f760d7a) |

### 3.3 Own Avalanche L1

<!-- Only if you claim the L1 bonus. Otherwise write "N/A: we run on C-Chain." -->

N/A: we run on Avalanche C-Chain (Fuji). GuardVault needs the C-Chain's secp256r1 precompile and Chainlink AVAX/USD feed, not its own gas token or permissioning.

## 4. Built at the event

<!--
The project starts at kickoff (2 Dec 2026, 19:00 Istanbul). Code written
before kickoff and existing projects are not accepted; the oldest project
commit and every deployment must be after kickoff, and the judge tool checks.
An idea you had earlier is fine. Open-source libraries, frameworks and
starter kits are fine; list them. AI use is unlimited; say how you used it.
-->

- **First commit of the project:** 3 Dec 2026, 15:28 Istanbul (UTC+3), [`d9cbe7a`](https://github.com/nergiskartal/defi-hackathon-template-2/commit/d9cbe7a), after kickoff on 2 Dec 19:00. The commits before it are the event template.
- **Why this repository is not in the template's fork network:** it started as a fork of [Zireaelst/defi-hackathon-template](https://github.com/Zireaelst/defi-hackathon-template). When the organizers first asked for private repositories, we detached it from the fork network (a fork cannot be made private), as instructed. The organizers confirmed that judging continues for repositories that are not forks as long as they follow the template. The template history is kept: the first three commits (`f5b3a72`, `92cb3ba`, `f62add6`) are the template's own commits with the same hashes, and the project starts at `d9cbe7a`.
- **Open-source libraries / starter kits:** [OpenZeppelin Contracts v5.5.0](https://github.com/OpenZeppelin/openzeppelin-contracts) (`ReentrancyGuard`, `WebAuthn`/`P256`, `Base64`), [forge-std](https://github.com/foundry-rs/forge-std), [Foundry](https://github.com/foundry-rs/foundry).
- **How you used AI:** The contract (`contracts/src/GuardVault.sol`) and its tests (`contracts/test/GuardVault.t.sol`) were written with Claude (Opus) on claude.ai on 3 Dec 2026, 10:40–10:56 Istanbul, after kickoff; not published or taken from another project before. Setup, deployment and frontend were done with Claude Code, using the Avalanche MCP server for docs and onchain lookups.

---

## 5. Problem

Most crypto losses of ordinary users are not protocol hacks but payments the user (or a thief) makes from their own wallet:

- **Address poisoning.** A scammer sends a tiny transfer from an address that starts and ends like one of your real contacts. Next time you copy an address from your history, you copy theirs, and the money is gone.
- **"Send it now" scams.** Fake support, fake investment, fake relative in trouble: the victim is rushed into a first-ever payment to a new address.
- **Stolen wallet or phone.** Whoever holds the key can empty the wallet in one transaction, at any hour.

A bank stops much of this with simple rules: a delay on the first payment to a new payee, a daily limit, a second factor for big amounts, and a freeze button. A normal wallet has none of them: one signature moves everything, instantly and irreversibly. Multisigs exist, but they ask an ordinary user to manage a second wallet and a second seed phrase, which is exactly the kind of user who does not.

## 6. Solution

GuardVault is a personal vault contract (one per user, created by a factory) that enforces those bank rules on chain. The owner keeps their normal wallet; the guardian is a passkey on a second device (phone Face ID / fingerprint), so there is no second seed phrase.

1. **The user opens a vault** on the live site: creates a passkey on their phone (the guardian), and the factory deploys their vault with a $0.50 daily limit and a 2-minute new-payee delay (demo values), funded with a first deposit.
2. **They send from the vault.** To a trusted contact under the daily limit, the money goes at once. To a new payee, the payment is queued and can be cancelled during the delay; after it the owner executes it and the payee becomes trusted. If the amount would push today's total over the USD limit (priced with Chainlink AVAX/USD), it waits for the guardian passkey. If the price feed is stale or broken, the vault fails safe and asks for the guardian too.
3. **Address poisoning is blocked.** A payee whose first 2 and last 2 bytes match a trusted contact but who is not that contact is rejected, by the contract and with a plain-language warning in the app.
4. **Stolen wallet:** the owner can freeze the vault, and so can the guardian alone, from any device and without a wallet: the passkey signs and our relayer pays the gas. Only the guardian can unfreeze.

**What makes it different:**
- The protection lives in the contract, not in a wallet's UI warning, so a thief with the owner's key still faces the delay, the limit and the freeze.
- The second factor is a passkey verified on chain through Avalanche's secp256r1 precompile: no second wallet, no seed phrase, cheap enough for everyday use.

**Business model:** GuardVault is non-custodial: we never touch user funds and take no commission on transfers. Revenue comes from the security service.
1. **Individuals (freemium).** Free: one vault with the basic rules (new-payee delay, lookalike block, daily limit, passkey guardian). Premium (assumption: $3–5 a month): several guardians, custom rules (by time, country, token), guardian gas paid by the relayer, Telegram/SMS/e-mail alerts.
2. **SDK / licence for wallets and exchanges (B2B2C), the main path to scale.** Wallets and exchanges add "GuardVault protection" to their withdrawal flow, priced per active protected user or as a yearly licence. Their gain: less fraud-driven support load and reputational damage.
3. **SMB and DAO treasuries (SaaS).** Multi-approval, spending policies, a vendor address book and an audit log, as a monthly subscription by number of vaults and approvers.

Go-to-market: start with crypto users and communities in Türkiye; the first B2B target is a Turkish exchange or wallet that wants protection in its withdrawal flow. Costs: relayer gas (a guardian action is about 55–130k gas on Avalanche, low thanks to the precompile; about 0.0003 AVAX in our estimate), smart-contract audits, infrastructure.

## 7. Demo

<!-- Screenshots or GIFs of the real product. Put the files in docs/assets/. -->

![GuardVault home screen on the live site](docs/assets/home.png)

The [demo video](https://youtu.be/5c2Uc3kvQFk) (2:03) shows every screen: opening a vault, a queued first payment, the over-limit approval with the passkey, and the walletless freeze.

**How to try it:** You need MetaMask (or another browser wallet) on Avalanche Fuji with a little test AVAX from the [Builder Console faucet](https://build.avax.network/console/primary-network/faucet), and a device that supports passkeys (phone or laptop with Face ID / fingerprint / Windows Hello).

1. Open https://guardvault-delta.vercel.app and connect the wallet (the app offers to switch to Fuji).
2. **Kasam → open a vault:** create the security key (passkey), then confirm the deposit (e.g. 0.1 AVAX) in the wallet.
3. **Gönder:** send 0.01 AVAX to any address you control → "queued, new payee"; after 2 minutes press **Şimdi gönder** in **Bekleyenler** (or **İptal et** to cancel).
4. Send more than ~$0.50 → it waits for the security key; **Güvenlik anahtarıyla onayla** in **Bekleyenler**.
5. **Acil durum:** with no wallet connected, enter your vault address and press **Kasayı dondur (cüzdansız)**; only the passkey is asked. Unfreeze in **Güvenlik**.

Everything runs on testnet; no real funds. (MetaMask showed a false-positive "Malicious site" warning on this domain until 5 Dec; see the note below.)

**Recorded demo run (Fuji, 4 Dec 2026, from the live site).** Vault `0xF0be1aA943B16201fc9FfE0972363EfEBEa2911d`; every transaction is listed with its events in [section 3.2](#32-transactions-the-demo-shows).

1. 19:39 — new payee, 0.05 AVAX → held for 120 s (`Queued`, `new-payee`): [0x13342e4d…](https://testnet.snowtrace.io/tx/0x13342e4d234325e71461ae94a104e777015ad22859144c2c0a015e1ba317df55)
2. 19:41 — delay over, "Şimdi gönder" → paid, payee now trusted: [0xe361d456…](https://testnet.snowtrace.io/tx/0xe361d456d0414c81f1ae5ca9c4554146a6eee701809a1a5e0cec94868b6fbf7c)
3. 19:44 — 0.05 AVAX more, over the $0.50 daily limit → held for the guardian (`Queued`, `over-daily-limit`): [0x6de06ccb…](https://testnet.snowtrace.io/tx/0x6de06ccb01a9bddfa9466c6ffe39bece29fac0ec3fd844fb2e673db630085bae)
4. 19:45 — passkey approval from the second device → paid: [0x4ee84305…](https://testnet.snowtrace.io/tx/0x4ee843058b0b6c33ba4e20e877d83beb999c36e19fc6da20d8491f8e2ee63e6c)
5. 20:25 — "Acil durum" tab, no wallet connected: passkey only, relayer pays the gas → vault frozen (`guardianFreeze`): [0xc15972ca…](https://testnet.snowtrace.io/tx/0xc15972ca6d812df95206b876819197fb2b021e599a00427cc5ee3179c5579af2)
6. 20:26 — Güvenlik tab: passkey only, relayer pays the gas → vault open again (`guardianUnfreeze`): [0x2fe31752…](https://testnet.snowtrace.io/tx/0x2fe31752e2222ea007f4c41168c2065af4a742daa582a751f1e2ca610f760d7a)

Times are Istanbul (UTC+3). In this run the payee was the owner's own MetaMask address `0x397344c8ddCBa681B66396161CD012eFA65F2893`. Steps 5 and 6 were sent by the relayer `0x520AC0F0bBd8959320239c63C2e95d4C09c8b344`; the vault checked the passkey signature itself.

**Address-poisoning demo (rule 2).** Trusted contact and a lookalike with the same first 2 and last 2 bytes, different middle:

| | Address |
|---|---|
| Trusted contact | `0xD8189966f3752c670fb565FdeFd7cD36Abd9e5A9` |
| Lookalike (fake) | `0xD8189966F3752c670fB5BB50eFD7CD36Abd9e5a9` |

Computed as `real XOR (0xdead << 64)`, the same construction as `_twin()` in `contracts/test/GuardVault.t.sol`; only 4 hex digits in the middle differ. Nobody holds a key for the fake address: never send funds to it. The vault rejects it only while the real address is trusted, so first add `0xD818…e5A9` in **Güvenlik → Kayıtlı kişiler** (or send to it once and execute after the delay), then paste the fake into **Gönder**: the page warns before sending and `send` reverts with `LookalikeAddress(0xD818…e5A9)`. The page has no button that generates lookalikes; this one is for the demo only.

**MetaMask "Malicious site" warning (false positive, no longer shown).** On 4 Dec 2026 MetaMask showed a site-level warning on `guardvault-delta.vercel.app` ("Malicious site", in Turkish "Kötü amaçlı site"). It was advisory and did not block anything: "I understand the risk and want to proceed anyway" ("Riski biliyor ve yine de ilerlemek istiyorum") let users continue. **As of 5 Dec 2026, 12:37 Istanbul, MetaMask no longer shows the warning.** What we found and did:

- The domain is **not** on MetaMask's phishing lists (neither the `eth-phishing-detect` config on GitHub nor MetaMask's hosted stale list), and `vercel.app` as a whole is not blocked. Phishing-list hits show the full-page "Deceptive site ahead" block instead, not this dialog.
- This dialog came from MetaMask's site scanning ("security alerts"), which MetaMask runs with partners including Blockaid. Which provider flagged the site was not shown. A plausible trigger is a brand-new domain on shared `vercel.app` hosting that asks users to deposit into a contract. That is a guess, not confirmed.
- A false-positive report was submitted to Blockaid (https://report.blockaid.io/mistake) on 4 Dec 2026 at 20:23 (Istanbul), pointing to this repository and the verified contracts. The warning was gone when we checked again on 5 Dec at 12:37; we received no separate notice, so we assume the report was accepted.
- The domain stays as it is: the guardian passkeys are bound to it (WebAuthn rpId), so moving to another domain would make every existing passkey unusable.

## 8. Architecture

<!--
Edit the diagram below (GitHub renders Mermaid). Show the real components
and the real data flow: frontend, wallet, contracts, oracles, backend or
indexer, AI model calls, other protocols.
-->

```mermaid
flowchart LR
    User([User]) --> Frontend[Frontend: Vite + React on Vercel]
    Frontend --> Wallet[Owner wallet: MetaMask]
    Frontend --> Passkey[Guardian passkey: WebAuthn on phone/laptop]
    Wallet -->|createVault, send, execute, cancel, freeze| Contracts[(GuardVaultFactory + GuardVault on Fuji)]
    Frontend -->|signed guardian action| Relayer[Relayer: Vercel Function /api/relay]
    Relayer -->|guardianFreeze/Unfreeze/Approve/Cancel/AddPayee| Contracts
    Contracts -->|P-256 verify| Precompile[secp256r1 precompile 0x…0100]
    Contracts -->|AVAX/USD| Oracle[Chainlink AVAX/USD on Fuji]
```

**Components**

| Component | Responsibility | Tech |
|---|---|---|
| `GuardVaultFactory` | Deploys one vault per user with the guardian public key and limits; lists each owner's vaults (`vaultsOf`) | Solidity |
| `GuardVault` | Holds AVAX; enforces new-payee delay, lookalike block, USD daily limit, freeze; verifies guardian passkey signatures | Solidity, OpenZeppelin `WebAuthn`/`P256`, Chainlink |
| Frontend | Turkish, plain-language UI: open vault, send with live checks and forecast, pending list with countdown, security, emergency freeze | Vite, React, wagmi, viem, ox (`WebAuthnP256`) |
| Relayer | Pays gas for guardian actions so they work without a wallet; allow-list, factory check, simulation before sending | Vercel Function, viem |
| Price feed | AVAX/USD for the daily limit | Chainlink on Fuji (`0x5498…06aD`) |

**Key flows:** *Over-limit payment.* The owner calls `send(to, amount)`. The vault reads Chainlink AVAX/USD, converts the amount to USD (8 decimals) and adds it to today's total; over the limit, it stores the transfer as pending with `needsGuardian` and emits `Queued`. In the app the guardian presses approve: the frontend reads `challengeFor(keccak256(abi.encode("APPROVE", id)))`, which binds vault, chain ID, guardian nonce and action; the passkey signs it with user verification; the relayer simulates and sends `guardianApprove(id, auth)`; the vault verifies the WebAuthn signature through the secp256r1 precompile, bumps the nonce and pays out (`GuardianApproved`, `Sent`).

**Design decisions:**
- **Passkey guardian, verified on chain.** A second wallet would be safer than nothing but is unusable for our target user. A passkey is already on their phone; Avalanche's P-256 precompile makes checking it on chain cheap.
- **Rules in the contract, not in the app.** The app only explains what the contract will do; a stolen owner key cannot skip the delay, the limit or the freeze.
- **Fail safe.** If the price is stale or the feed breaks, every send needs the guardian instead of passing unchecked. No admin, no upgrade, no pause key: the factory has no owner and each vault only knows its owner and guardian.

**Relayer: a real infrastructure component (`frontend/api/relay.ts`)**

Guardian actions are signed by a passkey, which has no AVAX to pay gas. The relayer is a Vercel Function at `POST /api/relay` that pays that gas, so the guardian can act **without any wallet**. The main case is the stolen-wallet scenario: on the "Acil durum" tab the user enters the vault (or their wallet) address, signs `FREEZE` with the passkey, and the relayer sends `guardianFreeze`. Approve, unfreeze and add-payee in the app go through it too.

For each request it does, and stops at the first failure:

1. **Allow-list.** The calldata must decode as one of `guardianFreeze`, `guardianUnfreeze`, `guardianApprove`, `guardianCancel`, `guardianAddPayee`. Everything else is refused (`guardianSetLimits` and `guardianRotate` are deliberately not relayed).
2. **Only our vaults.** The target must be a vault our factory created: `factory.vaultsOf(vault.owner())` must contain it. Only the factory writes that list, so a look-alike contract cannot pass.
3. **Simulate first.** The call is simulated from the relayer address. If it would revert (wrong passkey, replayed signature, frozen vault, …) the relayer returns the vault's error name and sends nothing, so failed calls cost no gas.
4. **Send.** Gas is estimated, capped at 600,000, and the transaction is signed with the relayer key and sent. The response is the transaction hash; the app waits for the receipt and shows "Zincirde gör ↗".

**What the relayer cannot do.** It holds no authority over any vault. The vault checks the passkey signature itself on chain (secp256r1 precompile), and the challenge binds vault, chain, nonce and the exact action, so the relayer cannot forge a guardian action, change one (other arguments break the signature), or replay one (the nonce moves on). It cannot call `send`, `execute`, `cancel` or `freeze`, which are owner-only. **The only thing it can do is refuse to forward**, or be offline. Then the owner's wallet can still call the same guardian functions directly and pay the gas itself; the relayer is a convenience for gas, not a trust assumption for funds.

**Key handling.** The relayer key was generated for this purpose only and was written straight into Vercel as a Sensitive environment variable (`RELAYER_PRIVATE_KEY`). It is not in the repo, not in any `.env` file and was never printed. The wallet holds only a small amount of Fuji test AVAX for gas.

### 8.1 Security and risks

<!--
Technical Execution & Security is 25% of the score. For each risk: does it
apply, how is it handled, which test covers it. "N/A" plus a reason is a
valid answer; an empty row is not.
-->

| Risk | Applies? | How it is handled | Test |
|---|---|---|---|
| Reentrancy | Yes: the vault pays out with a low-level `call`. | `send`, `execute` and `guardianApprove` are `nonReentrant`; state (status `Executed`, spent amount) is written before `_pay`; a failed payout reverts (`TransferFailed`). | `test_RevertWhen_PayeeRejectsFunds` |
| Oracle manipulation / stale prices | Yes: the daily limit is priced with Chainlink AVAX/USD. | Chainlink aggregator (not a DEX spot price). A non-positive answer, a zero `updatedAt`, an answer older than `maxPriceAge` (86,400 s on Fuji) or a reverting feed all count as "no price", and then every send needs the guardian (fail safe). | `test_StalePrice_FailsSafe_NeedsGuardian`, `test_BrokenFeed_FailsSafe`, `test_UsdValue` |
| Liquidation / insolvency / bad debt | N/A: no lending, no borrowing, no shares; each vault only holds its owner's AVAX. | A payout checks the balance at execution (`InsufficientBalance`). | `test_RevertWhen_InsufficientBalance` |
| Access control (admin, upgrade, pause) | Yes. | No admin, no proxy, no upgrade. Owner is immutable; only the owner can `send`, `execute`, `cancel`, `freeze`. Guardian actions need a valid passkey signature over a vault/chain/nonce/action-bound challenge. The owner can freeze but not unfreeze. A stolen owner key still faces the delay and the limit. | `test_RevertWhen_NotOwner`, `test_OwnerCanFreezeButNotUnfreeze`, `test_StolenKey_AttackerCannotDrainQuickly`, `test_GuardianRotate_OldKeyStopsWorking` |
| Decimals and rounding | Yes: wei (18) × feed (8) → USD (8). | `usd = amount * price * 1e8 / 10**(18 + feedDecimals)`, reading `decimals()` from the feed; rounding down can only under-count by less than $0.00000001 per transfer. The day resets on `block.timestamp / 1 days` (UTC). | `test_UsdValue`, `test_LimitAccumulatesOverTheDay_AndResets` |
| Front-running / MEV | Low. | No prices are traded and no slippage exists. A guardian signature seen in the mempool can only be submitted as is (same action, same vault), so copying it does nothing new; the nonce makes it single-use. | `test_RevertWhen_SignatureReplayed`, `test_RevertWhen_SignatureForOtherAction` |
| First-depositor / share inflation (vaults) | N/A: a GuardVault is a personal vault without shares or other depositors' accounting. | — | — |
| Guardian WebAuthn signature: rpId / origin not checked on chain | Yes, accepted for the hackathon. OpenZeppelin `WebAuthn.verify` deliberately skips the `rpIdHash` in `authenticatorData` and the `origin` in `clientDataJSON`; GuardVault adds no such check. **Impact:** the contract accepts any valid signature from the guardian key over the right challenge, whichever site or client asked for it. Browsers and authenticators only let `guardvault-delta.vercel.app` (and its own subdomains) use the passkey, so a phishing site on another domain cannot get a signature. The remaining risk is a compromised frontend on the real domain (Vercel account takeover, malicious npm dependency, XSS) or a malicious extension/native client: the passkey prompt does not show which action is being signed, so the user could approve, for example, `ADD_PAYEE`, `SET_LIMITS` or `ROTATE` without seeing it. Moving funds still needs the owner's wallet for `send`. | **In place:** the challenge binds vault address, chain ID, the guardian nonce and the exact action and arguments (`challengeFor`), so a signature works once, for one action, on one vault (no replay, no reuse for another action); user verification (biometric/PIN) is required. **Next:** (1) store the expected `rpIdHash` (`sha256("guardvault-delta.vercel.app")`) per vault and check it and the `origin` prefix in `_checkGuardian` (one sha256 and a compare; a contract change, not made yet); (2) add an expiry to the challenge, as OpenZeppelin recommends; (3) time-lock `guardianRotate` and `guardianSetLimits`; (4) custom domain, Vercel 2FA, pinned dependencies and a strict CSP for the frontend. | Binding covered by `test_RevertWhen_SignatureReplayed`, `test_RevertWhen_SignatureForOtherAction`, `test_RevertWhen_WrongPasskeySigns`, `test_RevertWhen_UserNotVerified`. No test for rpId/origin, because the contract does not check them. |

| Relayer abuse (draining its gas money, relaying for other contracts) | Yes | Only five guardian functions, only on vaults from our factory, and only calls that pass simulation are sent, so every relayed transaction carries a valid passkey signature for that vault. The remaining abuse is a vault owner spending the relayer's gas on their own valid guardian actions (e.g. freeze/unfreeze in a loop). The wallet holds a small amount of test AVAX, gas per call is capped at 600k, and when it runs out the app shows the error and the owner's wallet can still call the vault directly. **Next:** per-vault rate limit and a balance alert. | Reject paths checked against Fuji with a throwaway key: disallowed function → 400, non-GuardVault address → 403, fake passkey signature → 422 `BadGuardianSignature`, nothing sent. |

**Static analysis:** Foundry's built-in linter (`forge build`, Foundry 1.10.1), no compiler warnings. Slither/Aderyn were not run. Lint findings and our assessment:

| Lint | Count | Assessment |
|---|---|---|
| `arbitrary-send-eth` | 2 | By design: the owner chooses the payee; the delay, lookalike check, limit and freeze are the guard. |
| `block-timestamp` | 6 | Used for the new-payee delay and the UTC day of the limit; a few seconds of validator skew does not matter at these scales. |
| `unsafe-typecast` | 4 | `uint64(block.timestamp)` (safe for billions of years) and `uint256(answer)` after an `answer > 0` check. |
| `reentrancy-events` | 3 | `Sent` is emitted after the payout; the functions are `nonReentrant` and state is updated before the call, so only log order is affected. |
| `non-reentrant-not-first` | 3 | `onlyOwner`/`notFrozen` run first; they make no external calls. |
| `environment-read-across-mutation` | 5 | Test file only (`block.timestamp` around `vm.warp`). |

25 Foundry tests (1 fuzz) pass.

## 9. Tech stack

| Layer | Technology | Why this choice |
|---|---|---|
| Contracts | Solidity 0.8.28, Foundry 1.10, OpenZeppelin 5.5.0 (`ReentrancyGuard`, `WebAuthn`, `P256`) | Audited, maintained WebAuthn/P-256 code that uses the precompile when present |
| Frontend | Vite 8, React 19, TypeScript, wagmi 3, viem 2, ox (`WebAuthnP256`) | Small static app; ox handles passkey creation/signing and returns WebAuthn data in the shape the contract needs |
| Backend / indexing | Vercel Function (`/api/relay`), viem; no indexer (the app reads state from the vault directly) | Relayer next to the frontend, key kept as a Vercel secret |
| Oracles / data | Chainlink AVAX/USD on Fuji | Standard, decentralized feed with a heartbeat we can check for staleness |
| AI / ML | N/A in the product | AI was used to build it (section 4), not inside it |
| Blockchain | Avalanche Fuji C-Chain, secp256r1 precompile (ACP-204), Routescan/Snowtrace verification | Native P-256 verification for the passkey guardian |

## 10. AI and agents

<!-- If your project has no AI component, write "N/A". -->

N/A: GuardVault has no AI component in the product. AI tools used to build it are listed in section 4.

## 11. Getting started

<!--
Never put real API keys, private keys, seed phrases or passwords anywhere in
this repo. Name the services someone needs an account for; they bring their own.
-->

**Prerequisites:** [Foundry](https://getfoundry.sh) 1.10+ (installs solc 0.8.28 on first build), and a wallet with Fuji test AVAX from https://build.avax.network/console/primary-network/faucet.

```bash
git clone https://github.com/nergiskartal/defi-hackathon-template-2.git
cd defi-hackathon-template-2
cp .env.example .env   # then add your own keys
cd contracts && forge install foundry-rs/forge-std OpenZeppelin/openzeppelin-contracts@v5.5.0 --no-git && forge test
```

`contracts/lib/` is not committed; the `forge install` line above fetches the libraries.

**Environment variables:** variable names and what they are for. Values stay in your own `.env`, which is never committed.

| Variable | Required | What it is for |
|---|---|---|
| `FUJI_RPC_URL` | Yes | Fuji RPC endpoint |
| `PRIVATE_KEY` | Only to deploy | Fuji-only deployer key |
| `PRICE_FEED` | Only to deploy | Chainlink AVAX/USD feed passed to `GuardVaultFactory` (Fuji: `0x5498BB86BC934c8D34FDA08E81D444153d0D06aD`) |
| `RELAYER_PRIVATE_KEY` | Only for the relayer, and only in Vercel | Key of the wallet that pays gas for guardian actions (`/api/relay`). Set it as a Sensitive variable in the Vercel project, never in a file |
| `MAX_PRICE_AGE` | No | Seconds after which the price counts as stale and every send needs the guardian (default 86400) |

**Tests:** `cd contracts && forge test` runs 25 tests (24 unit, 1 fuzz) in `contracts/test/GuardVault.t.sol`: new-payee delay and cancel, address-poisoning lookalikes, USD daily limit with guardian approval, stale/broken price feed fail-safe, passkey signature checks (wrong key, replay, wrong action, no user verification), freeze/unfreeze, guardian key rotation, and failed payouts.

## 12. Project structure

```text
.
├── contracts/
│   ├── src/GuardVault.sol        GuardVault and GuardVaultFactory
│   ├── test/GuardVault.t.sol     25 Foundry tests (1 fuzz)
│   ├── script/Deploy.s.sol       factory deployment
│   └── broadcast/                recorded Fuji deployment
├── frontend/
│   ├── src/                      React app (Turkish UI), passkey and guardian helpers
│   └── api/relay.ts              relayer (Vercel Function)
├── scripts/check-submission.mjs  submission checker from the template
├── docs/assets/                  screenshot
└── hackathon.json                facts for the jury and the judge tool
```

## 13. What works, what does not

<!-- We want a real, live product. Mock data only for a feature that cannot run live yet, and always declared here and in hackathon.json → mocked. Claiming mocked parts as real costs more than declaring them. -->

| Feature | Status | Notes |
|---|---|---|
| Open a vault with a passkey guardian (factory) | ✅ Working | Live on Fuji |
| Rule 1: new-payee delay, cancel during the delay, auto-trust after | ✅ Working | Demo tx in 3.2 |
| Rule 2: address-poisoning lookalike block | ✅ Working | Contract + app warning; demo addresses in section 7 |
| Rule 3: USD daily limit (Chainlink) with guardian approval | ✅ Working | Demo tx in 3.2 |
| Rule 4: freeze (owner or guardian), unfreeze (guardian only) | ✅ Working | Walletless freeze through the relayer, demo tx in 3.2 |
| Relayer for guardian actions | ✅ Working | Allow-list, factory check, simulation |
| Guardian add payee | ✅ Working | In the app (Güvenlik) |
| Guardian set limits, rotate key | 🟡 Partial | In the contract and tests, no UI yet |
| Mainnet | ❌ Not started | Needs an audit first |

**Known limitations:** Native AVAX only (no tokens). One guardian per vault. The contract does not check WebAuthn rpId/origin (see 8.1). The relayer has no per-vault rate limit yet. Queued transfers do not reserve balance; payout checks the balance at execution.

**Next steps:** rpId/origin check and challenge expiry in the contract; time-lock on guardian rotate and limit changes; ERC-20/stablecoin support; several guardians; alerts (Telegram/SMS/e-mail); an SDK for wallets and exchanges; an independent security audit before mainnet; a legal review of the B2B product under crypto-asset service provider rules.

## 14. Team

| Name | Role in this project | GitHub | Contact (X / LinkedIn) |
|---|---|---|---|
| Nergis Kartal | Solo: product, contracts, frontend, relayer, demo | [@nergiskartal](https://github.com/nergiskartal) | via GitHub |

**After the hackathon:** The plan is to start with crypto users and communities in Türkiye and look for a first B2B partner (a Turkish exchange or wallet) for withdrawal protection; before mainnet, an independent security audit and a legal review of the B2B product.

## 15. Anything else

<!--
Free space. Anything the jury should know that did not fit above: user
interviews, research, market size, extra demos, lessons learned, answers to
the questions judges usually ask (HACKATHON.md, Procedure step 6). Use
whatever format you like, or delete the section.
-->

**Answers to likely questions**

- *Is it custodial?* No. Each user has their own vault; no one else, including us, can move its funds. The relayer can only forward guardian actions the passkey signed, or refuse to.
- *What if the user loses the phone with the passkey?* The guardian can be rotated with `guardianRotate` (needs the old guardian), and synced passkeys (iCloud Keychain, Google Password Manager) survive a lost device. Recovery without any guardian is a next step.
- *What if the price feed stops?* The vault fails safe: every send needs the guardian until the price is fresh again.

## 16. License

MIT, see [LICENSE](LICENSE).

---

<sub>Built at the DeFi Hackathon by 4Vision × Team1 Türkiye. Started from the DeFi Hackathon template, based on the <a href="https://github.com/Team1-Turkiye/hackathon-template">Team1 Türkiye hackathon template</a>.</sub>
