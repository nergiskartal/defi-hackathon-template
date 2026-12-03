import { avalancheFuji } from 'viem/chains'

export const chain = avalancheFuji

export const FACTORY_ADDRESS = '0xF8b10481BC9Ef97D252cBe5f0835258b27DAA96E' as const
export const PRICE_FEED_ADDRESS = '0x5498BB86BC934c8D34FDA08E81D444153d0D06aD' as const

/** Avalanche's secp256r1 (P-256) precompile, ACP-204 / EIP-7951. */
export const P256_PRECOMPILE = '0x0000000000000000000000000000000000000100' as const

/** Demo defaults for a new vault. */
export const DEFAULT_DAILY_LIMIT_USD = 0.5 // dollars
export const DEFAULT_NEW_PAYEE_DELAY = 120 // seconds

export const EXPLORER = 'https://testnet.snowtrace.io'
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}`
