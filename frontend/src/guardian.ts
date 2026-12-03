import { encodeAbiParameters, keccak256, type Address, type Hex, type PublicClient } from 'viem'
import { guardVaultAbi } from './abi'
import { signWithGuardian, type WebAuthnAuth } from './passkey'
import { guardianFor } from './useVault'

/**
 * Action hashes, exactly as GuardVault builds them with abi.encode(...):
 * the action name is an ABI-encoded string, followed by its arguments.
 */
export const action = {
  approve: (id: bigint) => keccak256(encodeAbiParameters([{ type: 'string' }, { type: 'uint256' }], ['APPROVE', id])),
  cancel: (id: bigint) => keccak256(encodeAbiParameters([{ type: 'string' }, { type: 'uint256' }], ['CANCEL', id])),
  freeze: () => keccak256(encodeAbiParameters([{ type: 'string' }], ['FREEZE'])),
  unfreeze: () => keccak256(encodeAbiParameters([{ type: 'string' }], ['UNFREEZE'])),
  addPayee: (payee: Address) =>
    keccak256(encodeAbiParameters([{ type: 'string' }, { type: 'address' }], ['ADD_PAYEE', payee])),
  setLimits: (dailyLimitUsd: bigint, delay: bigint) =>
    keccak256(
      encodeAbiParameters([{ type: 'string' }, { type: 'uint256' }, { type: 'uint64' }], ['SET_LIMITS', dailyLimitUsd, delay]),
    ),
}

/**
 * Reads the vault's challenge for this action (bound to vault, chain and current nonce)
 * and asks the guardian passkey to sign it.
 */
export async function guardianSign(client: PublicClient, vault: Address, actionHash: Hex): Promise<WebAuthnAuth> {
  const challenge = await client.readContract({
    address: vault,
    abi: guardVaultAbi,
    functionName: 'challengeFor',
    args: [actionHash],
  })
  return signWithGuardian(challenge, guardianFor(vault)?.credentialId)
}
