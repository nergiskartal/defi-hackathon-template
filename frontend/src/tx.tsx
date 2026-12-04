import { useState } from 'react'
import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
  type Hash,
  type TransactionReceipt,
} from 'viem'
import { usePublicClient } from 'wagmi'
import { txUrl } from './config'

/** Plain-Turkish messages for GuardVault's custom errors. */
export const ERROR_TEXT: Record<string, string> = {
  NotOwner: 'Bu kasa bu cüzdana ait değil.',
  IsFrozen: 'Kasa donduruldu. Açmak için güvenlik anahtarın gerekiyor.',
  InvalidParams: 'Bilgilerde bir eksik var, kontrol et.',
  InsufficientBalance: 'Kasada yeterli para yok.',
  LookalikeAddress: 'Bu adres kayıtlı bir kişinin adresine çok benziyor. Sahte olabilir, gönderim durduruldu.',
  NotPending: 'Bu işlem artık beklemede değil.',
  TooEarly: 'Bekleme süresi henüz dolmadı.',
  NeedsGuardian: 'Bu işlem için güvenlik anahtarı onayı gerekiyor.',
  BadGuardianSignature: 'Güvenlik anahtarı onayı geçersiz. Doğru anahtarı kullandığından emin ol.',
  TooManyPayees: 'Kayıtlı kişi sınırına ulaşıldı.',
  TransferFailed: 'Alıcı adres parayı kabul etmedi.',
}

export function friendlyError(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return 'İşlemi iptal ettin.'
    const reverted = e.walk((x) => x instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName
      if (name && ERROR_TEXT[name]) return ERROR_TEXT[name]
    }
    return e.shortMessage
  }
  const msg = (e as Error)?.message ?? String(e)
  if (/NotAllowedError|cancel|abort/i.test(msg)) return 'Güvenlik anahtarı onayı iptal edildi.'
  return msg
}

export type TxState =
  | { status: 'idle' }
  | { status: 'signing'; note?: string }
  | { status: 'pending'; hash: Hash }
  | { status: 'success'; hash: Hash }
  | { status: 'error'; message: string; hash?: Hash }

/** Sends a transaction (via `send`) and waits for its receipt. */
export function useTx() {
  const client = usePublicClient()
  const [state, setState] = useState<TxState>({ status: 'idle' })

  /** Returns the receipt on success, undefined otherwise (the state then holds the error). */
  async function run(send: () => Promise<Hash>, note?: string): Promise<TransactionReceipt | undefined> {
    setState({ status: 'signing', note })
    let hash: Hash | undefined
    try {
      hash = await send()
      setState({ status: 'pending', hash })
      const receipt = await client!.waitForTransactionReceipt({ hash })
      if (receipt.status !== 'success') {
        setState({ status: 'error', message: 'İşlem zincirde başarısız oldu.', hash })
        return undefined
      }
      setState({ status: 'success', hash })
      return receipt
    } catch (e) {
      setState({ status: 'error', message: friendlyError(e), hash })
      return undefined
    }
  }

  const busy = state.status === 'signing' || state.status === 'pending'
  return { state, run, busy, reset: () => setState({ status: 'idle' }) }
}

export function ChainLink({ hash }: { hash: Hash }) {
  return (
    <a className="chainlink" href={txUrl(hash)} target="_blank" rel="noreferrer">
      Zincirde gör ↗
    </a>
  )
}

/** One line under a button: what happened, plus the Snowtrace link once there is a transaction. */
export function TxStatus({ state, success }: { state: TxState; success: string }) {
  switch (state.status) {
    case 'idle':
      return null
    case 'signing':
      return <p className="muted">{state.note ?? 'Cüzdanında ya da açılan pencerede onay ver…'}</p>
    case 'pending':
      return (
        <p className="muted">
          Zincire gönderildi, onaylanıyor… <ChainLink hash={state.hash} />
        </p>
      )
    case 'success':
      return (
        <p className="ok">
          {success} <ChainLink hash={state.hash} />
        </p>
      )
    case 'error':
      return (
        <p className="warn">
          {state.message} {state.hash && <ChainLink hash={state.hash} />}
        </p>
      )
  }
}
