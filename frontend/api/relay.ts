/**
 * GuardVault relayer (Vercel Function, POST /api/relay).
 *
 * Pays the gas for guardian (passkey) actions so they work without a wallet,
 * e.g. freezing the vault from a phone after the owner's wallet is stolen.
 *
 * What it does, in order, and refuses at the first failed step:
 *   1. The calldata must be one of five guardian functions (allow-list by selector).
 *   2. The target must be a vault made by our GuardVaultFactory:
 *      factory.vaultsOf(vault.owner()) contains it. Only the factory writes that list.
 *   3. The call is simulated from the relayer address; a revert (bad passkey
 *      signature, frozen vault, ...) is returned as an error and nothing is sent.
 *   4. Only then it signs and sends the transaction and returns the hash.
 *
 * It cannot forge anything: the vault verifies the passkey signature itself
 * (secp256r1 precompile). The relayer can only refuse to forward.
 *
 * Its key lives only in the RELAYER_PRIVATE_KEY environment variable on Vercel.
 */
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  decodeFunctionData,
  http,
  isAddress,
  isHex,
  parseAbi,
  type Address,
  type Hex,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { avalancheFuji } from 'viem/chains'

declare const process: { env: Record<string, string | undefined> } // Node global; avoids adding @types/node

const FACTORY: Address = '0xF8b10481BC9Ef97D252cBe5f0835258b27DAA96E'
const RPC = process.env.FUJI_RPC_URL || 'https://api.avax-test.network/ext/bc/C/rpc'
const GAS_CAP = 600_000n // a guardian action uses ~130k on Fuji; anything far above is refused

const AUTH = '(bytes32 r, bytes32 s, uint256 challengeIndex, uint256 typeIndex, bytes authenticatorData, string clientDataJSON)'

/** Only these are relayed. guardianSetLimits and guardianRotate are deliberately left out. */
export const relayAbi = parseAbi([
  `function guardianFreeze(${AUTH} auth)`,
  `function guardianUnfreeze(${AUTH} auth)`,
  `function guardianApprove(uint256 id, ${AUTH} auth)`,
  `function guardianCancel(uint256 id, ${AUTH} auth)`,
  `function guardianAddPayee(address payee, string label, ${AUTH} auth)`,
  'error NotOwner()',
  'error IsFrozen()',
  'error InvalidParams()',
  'error InsufficientBalance()',
  'error LookalikeAddress(address resembles)',
  'error NotPending()',
  'error TooEarly()',
  'error NeedsGuardian()',
  'error BadGuardianSignature()',
  'error TooManyPayees()',
  'error TransferFailed()',
])

const vaultAbi = parseAbi(['function owner() view returns (address)'])
const factoryAbi = parseAbi(['function vaultsOf(address user) view returns (address[])'])

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

/** Contract error name (e.g. "BadGuardianSignature") if the error is a revert, else undefined. */
function revertName(e: unknown): string | undefined {
  if (!(e instanceof BaseError)) return undefined
  const r = e.walk((x) => x instanceof ContractFunctionRevertedError)
  return r instanceof ContractFunctionRevertedError ? (r.data?.errorName ?? 'Reverted') : undefined
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.RELAYER_PRIVATE_KEY as Hex | undefined
  if (!key || !isHex(key) || key.length !== 66) return json(503, { error: 'relayer-not-configured' })

  let body: { vault?: unknown; data?: unknown }
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'bad-request' })
  }
  const { vault, data } = body
  if (typeof vault !== 'string' || !isAddress(vault) || typeof data !== 'string' || !isHex(data) || data.length > 20_000) {
    return json(400, { error: 'bad-request' })
  }

  // 1. allow-listed guardian function only
  let call: ReturnType<typeof decodeFunctionData<typeof relayAbi>>
  try {
    call = decodeFunctionData({ abi: relayAbi, data })
  } catch {
    return json(400, { error: 'function-not-allowed' })
  }

  const client = createPublicClient({ chain: avalancheFuji, transport: http(RPC) })

  // 2. vault must come from our factory
  try {
    const owner = await client.readContract({ address: vault, abi: vaultAbi, functionName: 'owner' })
    const vaults = await client.readContract({ address: FACTORY, abi: factoryAbi, functionName: 'vaultsOf', args: [owner] })
    if (!vaults.some((v) => v.toLowerCase() === vault.toLowerCase())) return json(403, { error: 'not-a-guardvault' })
  } catch {
    return json(403, { error: 'not-a-guardvault' })
  }

  const account = privateKeyToAccount(key)

  // 3. simulate from the relayer address; a revert means nothing is sent
  let gas: bigint
  try {
    await client.simulateContract({ account, address: vault, abi: relayAbi, ...call } as Parameters<typeof client.simulateContract>[0])
    gas = await client.estimateGas({ account: account.address, to: vault, data })
  } catch (e) {
    return json(422, { error: 'simulation-failed', revert: revertName(e) })
  }
  if (gas > GAS_CAP) return json(422, { error: 'gas-too-high' })

  // 4. send
  try {
    const wallet = createWalletClient({ account, chain: avalancheFuji, transport: http(RPC) })
    const hash = await wallet.sendTransaction({ to: vault, data, gas: (gas * 12n) / 10n })
    return json(200, { hash, functionName: call.functionName, relayer: account.address })
  } catch (e) {
    const msg = e instanceof BaseError ? e.shortMessage : String(e)
    return json(502, { error: /insufficient funds/i.test(msg) ? 'relayer-out-of-gas-money' : 'send-failed' })
  }
}

export function GET(): Response {
  return json(200, { ok: true, allowed: relayAbi.filter((x) => x.type === 'function').map((x) => x.name) })
}
