import { useAccount, useBalance, useReadContract, useReadContracts } from 'wagmi'
import type { Address } from 'viem'
import { guardVaultAbi, guardVaultFactoryAbi } from './abi'
import { FACTORY_ADDRESS } from './config'
import type { GuardianKey } from './passkey'

const REFRESH = 8_000

/** The connected owner's newest vault (the factory keeps a list per owner). */
export function useMyVault() {
  const { address } = useAccount()
  const vaults = useReadContract({
    address: FACTORY_ADDRESS,
    abi: guardVaultFactoryAbi,
    functionName: 'vaultsOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  })
  const list = (vaults.data ?? []) as readonly Address[]
  if (list.length) rememberLastVault(list[list.length - 1])
  return {
    owner: address,
    vault: list.length ? list[list.length - 1] : undefined,
    isLoading: vaults.isLoading,
    refetch: vaults.refetch,
  }
}

/** Live status of a vault: balance, its USD value, today's spending, limit, delay, frozen. */
export function useVaultStatus(vault: Address | undefined) {
  const balance = useBalance({ address: vault, query: { enabled: !!vault, refetchInterval: REFRESH } })
  const c = { address: vault, abi: guardVaultAbi } as const
  const reads = useReadContracts({
    contracts: [
      { ...c, functionName: 'spentToday' },
      { ...c, functionName: 'dailyLimitUsd' },
      { ...c, functionName: 'newPayeeDelay' },
      { ...c, functionName: 'frozen' },
      { ...c, functionName: 'transferCount' },
      { ...c, functionName: 'usdValue', args: [balance.data?.value ?? 0n] },
    ],
    query: { enabled: !!vault, refetchInterval: REFRESH },
  })
  const r = reads.data
  const value = r?.[5]?.result as readonly [bigint, boolean] | undefined
  return {
    balance: balance.data?.value,
    balanceUsd: value?.[1] ? value[0] : undefined,
    priceOk: value?.[1],
    spentToday: r?.[0]?.result as bigint | undefined,
    dailyLimitUsd: r?.[1]?.result as bigint | undefined,
    newPayeeDelay: r?.[2]?.result as bigint | undefined,
    frozen: r?.[3]?.result as boolean | undefined,
    transferCount: r?.[4]?.result as bigint | undefined,
    refetch: () => {
      balance.refetch()
      reads.refetch()
    },
  }
}

// --- the guardian passkey's id, remembered per vault in this browser (convenience only:
// signing still works without it, the browser then lists the site's passkeys).

const guardianStorageKey = (vault: string) => `guardvault.guardian.${vault.toLowerCase()}`
const pendingGuardianKey = 'guardvault.guardian.pending'

export function rememberGuardian(vault: string, key: GuardianKey) {
  try {
    localStorage.setItem(guardianStorageKey(vault), JSON.stringify(key))
  } catch {
    /* ignore */
  }
}

export function guardianFor(vault: string | undefined): GuardianKey | undefined {
  if (!vault) return undefined
  try {
    const raw = localStorage.getItem(guardianStorageKey(vault))
    return raw ? (JSON.parse(raw) as GuardianKey) : undefined
  } catch {
    return undefined
  }
}

/** The passkey created during "Kasa aç", kept until the vault exists. */
export function savePendingGuardian(key: GuardianKey | null) {
  try {
    if (key) localStorage.setItem(pendingGuardianKey, JSON.stringify(key))
    else localStorage.removeItem(pendingGuardianKey)
  } catch {
    /* ignore */
  }
}

export function loadPendingGuardian(): GuardianKey | null {
  try {
    const raw = localStorage.getItem(pendingGuardianKey)
    return raw ? (JSON.parse(raw) as GuardianKey) : null
  } catch {
    return null
  }
}

/** The last vault seen in this browser, so the walletless emergency freeze knows where to go. */
const lastVaultKey = 'guardvault.lastVault'

export function rememberLastVault(vault: string) {
  try {
    localStorage.setItem(lastVaultKey, vault)
  } catch {
    /* ignore */
  }
}

export function lastVault(): string {
  try {
    return localStorage.getItem(lastVaultKey) ?? ''
  } catch {
    return ''
  }
}
