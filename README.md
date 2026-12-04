<!--
╔══════════════════════════════════════════════════════════════════════════╗
  DEFI HACKATHON TEMPLATE · 4Vision × Team1 Türkiye · Avalanche

  How to use it:
  1. Fork https://github.com/Zireaelst/defi-hackathon-template (fork, do not
     "Use this template": the jury links your project to the event through
     the fork). Rename the fork to your project's name if you like.
  2. Build your project in the fork from kickoff, 2 Dec 2026 19:00 Istanbul.
     No code from before kickoff and no existing projects; the oldest
     project commit and every deployment must be after kickoff.
  3. Fill in every section of this README and hackathon.json. Replace each
     "TODO" with real content. A section that does not apply gets "N/A" plus
     one line saying why.
  4. Before you submit: no "TODO" may be left in this file, and every
     contract and transaction you list must be found on chain. Check with:
       node scripts/check-submission.mjs
  5. Delete this comment block and the participant notice below.

  The jury reads this README first and often only this README. If something
  is not written here, assume the jury will not know it.
  A filled-in example lives in docs/EXAMPLE_README.md.
╚══════════════════════════════════════════════════════════════════════════╝
-->

> [!IMPORTANT]
> **Participant?** Fork this repo, build your project in the fork and fill in this README and `hackathon.json`. Full instructions are in [docs/PARTICIPANT_GUIDE.md](docs/PARTICIPANT_GUIDE.md), the rules are in [HACKATHON.md](https://hackathon.4visiontalks.com/HACKATHON.md), and a filled-in example is in [docs/EXAMPLE_README.md](docs/EXAMPLE_README.md). Delete this notice when you start.

# TODO: Project name

**TODO: One sentence that says what the project does and for whom.**

<!-- Optional: a logo or a hero screenshot. Put images in docs/assets/. -->
<!-- ![Screenshot](docs/assets/hero.png) -->

---

## 1. At a glance

<!-- The jury reads this table first. Every row is required unless it says optional. Use full URLs. -->

| | |
|---|---|
| **Event** | DeFi Hackathon · 4Vision × Team1 Türkiye · 2–5 Dec 2026 · Arkhaus İstanbul |
| **Challenge / track** | TODO: Trading & Liquidity / Lending & Yield / Payments & Stablecoins / DeFi Infrastructure & Risk / Real-World Assets / Tokenization |
| **Short description** | TODO: 2 to 3 sentences. The problem, what you built, why it matters. |
| **Repository** | TODO: URL of this fork |
| **Live demo** | TODO: URL of the deployed frontend that talks to your contracts (required; Vercel or similar, not localhost, not a tunnel) |
| **Demo video** | TODO: 2.5 minutes at most (YouTube, Loom, Drive with public access) |
| **Pitch deck** | TODO: link with public access, or "N/A" (optional) |
| **Network** | TODO: Avalanche Fuji (43113) / Avalanche C-Chain (43114) / own Avalanche L1 (name, chain ID) |
| **L1 bonus claimed** | TODO: Yes / No. If yes, fill in section 3.3 |
| **Tech stack** | TODO: one line, e.g. Solidity, Foundry, Next.js, viem, Chainlink |
| **Team** | TODO: names, linked to the [Team](#14-team) section |
| **Status** | TODO: Working end to end / Partially working / Prototype with mocked parts |

## 2. Event partner technologies

<!--
Avalanche is the partner of this event, and Avalanche Integration is 20% of
the score. Describe the feature that relies on it, not just "we deployed on
Avalanche". A project that would work the same on any EVM chain scores in the
middle; that is fine if it is true. DT Cloud and Boundless support the event;
list them if you used them.
-->

**Partner(s) of this event:** Avalanche (main). DT Cloud and Boundless (supporters).

**Did you use the partner's products?** TODO: Yes / No. If no, one line on why.

**What Avalanche does in this product:** TODO: the feature that relies on it.

**What you would lose on another EVM chain:** TODO: one or two concrete points, or "Nothing specific; we chose it because …".

| Partner | Product | What it does in your project | How central is it? |
|---|---|---|---|
| Avalanche | TODO: e.g. C-Chain, own L1, ICM, ICTT, Builder Console, Avalanche MCP | TODO: the feature that relies on it | TODO: Core (the project does not work without it) / Supporting / Minor |
| TODO | TODO | TODO | TODO |

**Bonus tasks attempted:** TODO: "L1 bonus" (details in section 3.3), or "None".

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

| | |
|---|---|
| **Name / chain ID** | TODO |
| **RPC URL** | TODO: must stay reachable through judging |
| **Explorer** | TODO |
| **Gas token, validators, allowlists** | TODO |
| **Why not C-Chain** | TODO: the technical reason (own gas token, permissioned access, compliance, fee model, custom VM) |

## 4. Built at the event

<!--
The project starts at kickoff (2 Dec 2026, 19:00 Istanbul). Code written
before kickoff and existing projects are not accepted; the oldest project
commit and every deployment must be after kickoff, and the judge tool checks.
An idea you had earlier is fine. Open-source libraries, frameworks and
starter kits are fine; list them. AI use is unlimited; say how you used it.
-->

- **First commit of the project:** TODO: date and time, with timezone (after kickoff)
- **Open-source libraries / starter kits:** [OpenZeppelin Contracts v5.5.0](https://github.com/OpenZeppelin/openzeppelin-contracts) (`ReentrancyGuard`, `WebAuthn`/`P256`, `Base64`), [forge-std](https://github.com/foundry-rs/forge-std), [Foundry](https://github.com/foundry-rs/foundry).
- **How you used AI:** The contract (`contracts/src/GuardVault.sol`) and its tests (`contracts/test/GuardVault.t.sol`) were written with Claude (Opus) on claude.ai on 3 Dec 2026, 10:40–10:56 Istanbul, after kickoff; not published or taken from another project before. Setup, deployment and frontend were done with Claude Code, using the Avalanche MCP server for docs and onchain lookups.

---

## 5. Problem

TODO: Who has this problem, how they deal with it today, and why that is not good enough. Concrete beats general: one real scenario is better than three abstract claims.

## 6. Solution

TODO: What you built and how it solves the problem. Describe the user's path through the product step by step.

1. TODO: The user does …
2. TODO: The contract / system does …
3. TODO: The result is …

**What makes it different:** TODO: one or two points that set this apart from existing protocols.

**Business model:** TODO: who pays, for what, how much.

## 7. Demo

<!-- Screenshots or GIFs of the real product. Put the files in docs/assets/. -->

TODO: Screenshots of the key screens.

<!-- ![Main screen](docs/assets/screenshot-1.png) -->

**How to try it:** TODO: "do X - see Y" steps a judge can finish in under two minutes, plus any test wallet, faucet link or sample input they need. Never put real secrets or private keys here.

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

**MetaMask "Malicious site" warning (false positive).** MetaMask may show a site-level warning on `guardvault-delta.vercel.app` ("Malicious site", in Turkish "Kötü amaçlı site"). It is advisory and does not block anything: choose **"I understand the risk and want to proceed anyway"** ("Riski biliyor ve yine de ilerlemek istiyorum") to continue. What we checked on 4 Dec 2026:

- The domain is **not** on MetaMask's phishing lists (neither the `eth-phishing-detect` config on GitHub nor MetaMask's hosted stale list), and `vercel.app` as a whole is not blocked. Phishing-list hits show the full-page "Deceptive site ahead" block instead, not this dialog.
- This dialog comes from MetaMask's site scanning ("security alerts"), which MetaMask runs with partners including Blockaid. Which provider flagged the site is not shown. A plausible trigger is a brand-new domain on shared `vercel.app` hosting that asks users to deposit into a contract. That is a guess, not confirmed.
- A false-positive report was submitted to Blockaid (https://report.blockaid.io/mistake) on 4 Dec 2026 at 20:23 (Istanbul), pointing to this repository and the verified contracts. Blockaid's review is pending. A MetaMask support request (same text) is the other route.
- The domain stays as it is: the guardian passkeys are bound to it (WebAuthn rpId), so moving to another domain would make every existing passkey unusable.

## 8. Architecture

<!--
Edit the diagram below (GitHub renders Mermaid). Show the real components
and the real data flow: frontend, wallet, contracts, oracles, backend or
indexer, AI model calls, other protocols.
-->

```mermaid
flowchart LR
    User([User]) --> Frontend[TODO: Frontend]
    Frontend --> Wallet[TODO: Wallet]
    Wallet --> Contracts[(TODO: Contracts on Fuji / L1)]
    Contracts --> Oracle[TODO: Oracle / price feed]
    Frontend --> Backend[TODO: Backend / indexer, if any]
```

**Components**

| Component | Responsibility | Tech |
|---|---|---|
| TODO | TODO | TODO |

**Key flows:** TODO: walk through the most important transaction end to end, e.g. "When the user deposits, the vault reads the price from X, mints shares and …"

**Design decisions:** TODO: the two or three choices that shaped the system and why you made them.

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
| Reentrancy | TODO | TODO | TODO |
| Oracle manipulation / stale prices | TODO | TODO | TODO |
| Liquidation / insolvency / bad debt | TODO | TODO | TODO |
| Access control (admin, upgrade, pause) | TODO | TODO | TODO |
| Decimals and rounding | TODO | TODO | TODO |
| Front-running / MEV | TODO | TODO | TODO |
| First-depositor / share inflation (vaults) | TODO | TODO | TODO |
| Guardian WebAuthn signature: rpId / origin not checked on chain | Yes, accepted for the hackathon. OpenZeppelin `WebAuthn.verify` deliberately skips the `rpIdHash` in `authenticatorData` and the `origin` in `clientDataJSON`; GuardVault adds no such check. **Impact:** the contract accepts any valid signature from the guardian key over the right challenge, whichever site or client asked for it. Browsers and authenticators only let `guardvault-delta.vercel.app` (and its own subdomains) use the passkey, so a phishing site on another domain cannot get a signature. The remaining risk is a compromised frontend on the real domain (Vercel account takeover, malicious npm dependency, XSS) or a malicious extension/native client: the passkey prompt does not show which action is being signed, so the user could approve, for example, `ADD_PAYEE`, `SET_LIMITS` or `ROTATE` without seeing it. Moving funds still needs the owner's wallet for `send`. | **In place:** the challenge binds vault address, chain ID, the guardian nonce and the exact action and arguments (`challengeFor`), so a signature works once, for one action, on one vault (no replay, no reuse for another action); user verification (biometric/PIN) is required. **Next:** (1) store the expected `rpIdHash` (`sha256("guardvault-delta.vercel.app")`) per vault and check it and the `origin` prefix in `_checkGuardian` (one sha256 and a compare; a contract change, not made yet); (2) add an expiry to the challenge, as OpenZeppelin recommends; (3) time-lock `guardianRotate` and `guardianSetLimits`; (4) custom domain, Vercel 2FA, pinned dependencies and a strict CSP for the frontend. | Binding covered by `test_RevertWhen_SignatureReplayed`, `test_RevertWhen_SignatureForOtherAction`, `test_RevertWhen_WrongPasskeySigns`, `test_RevertWhen_UserNotVerified`. No test for rpId/origin, because the contract does not check them. |

| Relayer abuse (draining its gas money, relaying for other contracts) | Yes | Only five guardian functions, only on vaults from our factory, and only calls that pass simulation are sent, so every relayed transaction carries a valid passkey signature for that vault. The remaining abuse is a vault owner spending the relayer's gas on their own valid guardian actions (e.g. freeze/unfreeze in a loop). The wallet holds a small amount of test AVAX, gas per call is capped at 600k, and when it runs out the app shows the error and the owner's wallet can still call the vault directly. **Next:** per-vault rate limit and a balance alert. | Reject paths checked against Fuji with a throwaway key: disallowed function → 400, non-GuardVault address → 403, fake passkey signature → 422 `BadGuardianSignature`, nothing sent. |

**Static analysis:** TODO: e.g. `slither .` results, or "Not run".

## 9. Tech stack

| Layer | Technology | Why this choice |
|---|---|---|
| Contracts | TODO: e.g. Solidity, Foundry, OpenZeppelin | TODO |
| Frontend | TODO | TODO |
| Backend / indexing | TODO | TODO |
| Oracles / data | TODO | TODO |
| AI / ML | TODO: model, provider, framework, or "N/A" | TODO |
| Blockchain | TODO: network, language, tooling | TODO |

## 10. AI and agents

<!-- If your project has no AI component, write "N/A". -->

- **Model(s) and provider:** TODO
- **What the AI decides on its own:** TODO: which decisions the agent takes without a human, and which still need one.
- **Tools / onchain actions available to the agent:** TODO, with their limits (spending caps, allowlists, session keys).
- **Agent loop:** TODO: how it observes, decides and acts, and how often.
- **Guardrails:** TODO: limits, validations, human approval steps, what happens when the model is wrong.

## 11. Getting started

<!--
Never put real API keys, private keys, seed phrases or passwords anywhere in
this repo. Name the services someone needs an account for; they bring their own.
-->

**Prerequisites:** [Foundry](https://getfoundry.sh) 1.10+ (installs solc 0.8.28 on first build), and a wallet with Fuji test AVAX from https://build.avax.network/console/primary-network/faucet.

```bash
git clone https://github.com/nergiskartal/defi-hackathon-template.git
cd defi-hackathon-template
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
TODO: a short tree of the important folders and files, e.g.
.
├── contracts/      Solidity contracts, tests and deploy scripts
├── app/            frontend
├── hackathon.json  facts for the jury and the judge tool
└── docs/           diagrams and screenshots
```

## 13. What works, what does not

<!-- We want a real, live product. Mock data only for a feature that cannot run live yet, and always declared here and in hackathon.json → mocked. Claiming mocked parts as real costs more than declaring them. -->

| Feature | Status | Notes |
|---|---|---|
| TODO | ✅ Working / 🟡 Partial / 🧪 Mocked / ❌ Not started | TODO |

**Known limitations:** TODO

**Next steps:** TODO: what you would build in the next 3 months, and what you need for it.

## 14. Team

| Name | Role in this project | GitHub | Contact (X / LinkedIn) |
|---|---|---|---|
| TODO | TODO | TODO | TODO |

**After the hackathon:** TODO: will you keep building, and how much time can the team give it?

## 15. Anything else

<!--
Free space. Anything the jury should know that did not fit above: user
interviews, research, market size, extra demos, lessons learned, answers to
the questions judges usually ask (HACKATHON.md, Procedure step 6). Use
whatever format you like, or delete the section.
-->

TODO: or delete this section.

## 16. License

TODO: e.g. MIT, see [LICENSE](LICENSE). The template ships with MIT; change it if you need to.

---

<sub>Built at the DeFi Hackathon by 4Vision × Team1 Türkiye. Started from the DeFi Hackathon template, based on the <a href="https://github.com/Team1-Turkiye/hackathon-template">Team1 Türkiye hackathon template</a>.</sub>
