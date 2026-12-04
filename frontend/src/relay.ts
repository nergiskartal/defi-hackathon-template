import { encodeFunctionData, type Address, type Hash, type Hex, type PublicClient } from 'viem'
import { guardVaultAbi } from './abi'
import { guardianSign } from './guardian'
import type { WebAuthnAuth } from './passkey'
import { ERROR_TEXT } from './tx'

const RELAY_TEXT: Record<string, string> = {
  'relayer-not-configured': 'Aracı servis henüz hazır değil.',
  'relayer-out-of-gas-money': 'Aracı servisin işlem ücreti bakiyesi bitti.',
  'not-a-guardvault': 'Bu adres bir GuardVault kasası değil.',
  'function-not-allowed': 'Aracı servis bu işlemi iletmiyor.',
  'gas-too-high': 'İşlem beklenenden pahalı, aracı servis reddetti.',
  'send-failed': 'Aracı servis işlemi zincire gönderemedi.',
  'bad-request': 'İstek hatalı.',
}

/** Sends guardian calldata through /api/relay; the relayer pays the gas. Returns the tx hash. */
export async function relay(vault: Address, data: Hex): Promise<Hash> {
  let res: Response
  try {
    res = await fetch('/api/relay', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ vault, data }),
    })
  } catch {
    throw new Error('Aracı servise ulaşılamadı. İnternet bağlantını kontrol et.')
  }
  const body = (await res.json().catch(() => ({}))) as { hash?: Hash; error?: string; revert?: string }
  if (res.ok && body.hash) return body.hash
  if (body.revert) throw new Error(ERROR_TEXT[body.revert] ?? `Kasa işlemi reddetti (${body.revert}).`)
  throw new Error(RELAY_TEXT[body.error ?? ''] ?? 'Aracı servis bir hata döndü.')
}

type GuardianCall =
  | { functionName: 'guardianFreeze' | 'guardianUnfreeze' }
  | { functionName: 'guardianApprove' | 'guardianCancel'; id: bigint }
  | { functionName: 'guardianAddPayee'; payee: Address; label: string }

/** Signs the action with the guardian passkey, then relays it. No wallet needed. */
export async function guardianRelay(client: PublicClient, vault: Address, actionHash: Hex, call: GuardianCall): Promise<Hash> {
  const auth: WebAuthnAuth = await guardianSign(client, vault, actionHash)
  let data: Hex
  switch (call.functionName) {
    case 'guardianFreeze':
    case 'guardianUnfreeze':
      data = encodeFunctionData({ abi: guardVaultAbi, functionName: call.functionName, args: [auth] })
      break
    case 'guardianApprove':
    case 'guardianCancel':
      data = encodeFunctionData({ abi: guardVaultAbi, functionName: call.functionName, args: [call.id, auth] })
      break
    case 'guardianAddPayee':
      data = encodeFunctionData({ abi: guardVaultAbi, functionName: 'guardianAddPayee', args: [call.payee, call.label, auth] })
      break
  }
  return relay(vault, data)
}

export const GUARDIAN_NOTE = 'Güvenlik anahtarın (parmak izi / yüz / telefon) onay isteyecek. İşlem ücretini aracı servis öder.'
