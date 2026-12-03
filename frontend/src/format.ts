import { formatEther } from 'viem'

/** AVAX amount (wei) for people: up to 4 decimals, Turkish separators. */
export function avax(wei: bigint | undefined): string {
  if (wei === undefined) return '…'
  const n = Number(formatEther(wei))
  return `${n.toLocaleString('tr-TR', { maximumFractionDigits: 4 })} AVAX`
}

/** USD with 8 decimals (GuardVault's unit) → "$0,30". */
export function usd(value8: bigint | undefined): string {
  if (value8 === undefined) return '…'
  const n = Number(value8) / 1e8
  return n.toLocaleString('tr-TR', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function shortAddress(a: string | undefined): string {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : ''
}

/** Seconds → "2 dakika" / "45 saniye". */
export function duration(seconds: number): string {
  if (seconds >= 3600 && seconds % 3600 === 0) return `${seconds / 3600} saat`
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} dakika`
  if (seconds >= 60) return `${Math.floor(seconds / 60)} dk ${seconds % 60} sn`
  return `${seconds} saniye`
}
