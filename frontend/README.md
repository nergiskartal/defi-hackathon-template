# frontend/

GuardVault web app: Vite + React + TypeScript, wagmi/viem for the wallet and contracts, [ox](https://oxlib.sh) `WebAuthnP256` for the guardian passkey. The interface is in Turkish.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # output in dist/
npm run typecheck
```

Passkeys are bound to the site's domain: a passkey created on `localhost` does not work on the deployed site, and the other way round.

## Deploy (Vercel)

From this folder, after `npx vercel@66.2.0 login`:

```bash
npx vercel@66.2.0 --prod
```

Vercel detects Vite (build `npm run build`, output `dist`).

## Contract ABI

`src/abi.ts` is generated from the Foundry build. After changing the contracts, run from the repository root:

```bash
cd contracts && forge build && cd .. && python3 - <<'EOF'
import json
out = []
for name, path in (("guardVaultAbi", "contracts/out/GuardVault.sol/GuardVault.json"),
                   ("guardVaultFactoryAbi", "contracts/out/GuardVault.sol/GuardVaultFactory.json")):
    abi = json.load(open(path))["abi"]
    out.append(f"export const {name} = {json.dumps(abi, indent=2)} as const\n")
hdr = "// Generated from contracts/out by the command in frontend/README.md. Do not edit by hand.\n\n"
open("frontend/src/abi.ts", "w").write(hdr + "\n".join(out))
EOF
```

Addresses live in `src/config.ts`.
