import { useEffect, useState } from 'react'
import type { Address } from 'viem'
import { usePublicClient, useReadContracts, useWriteContract } from 'wagmi'
import { guardVaultAbi } from './abi'
import { avax, shortAddress } from './format'
import { action, guardianSign } from './guardian'
import { TxStatus, useTx } from './tx'
import { useVaultStatus } from './useVault'

type Transfer = {
  to: Address
  amount: bigint
  executeAfter: bigint
  needsGuardian: boolean
  approved: boolean
  status: number // 0 Pending, 1 Executed, 2 Cancelled
}

const STATUS = ['Bekliyor', 'Gönderildi', 'İptal edildi']

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

function Countdown({ until, now }: { until: number; now: number }) {
  const left = until - now
  if (left <= 0) return <span className="ok small">Bekleme süresi doldu</span>
  const m = Math.floor(left / 60)
  const s = left % 60
  return (
    <span className="small">
      ⏳ {m}:{String(s).padStart(2, '0')} kaldı
    </span>
  )
}

function PendingItem({ vault, id, t, now, onChange }: { vault: Address; id: bigint; t: Transfer; now: number; onChange: () => void }) {
  const client = usePublicClient()
  const { mutateAsync: write } = useWriteContract()
  const tx = useTx()
  const c = { address: vault, abi: guardVaultAbi } as const
  const ready = now >= Number(t.executeAfter)

  const execute = async () => {
    if (await tx.run(() => write({ ...c, functionName: 'execute', args: [id] }))) onChange()
  }
  const cancel = async () => {
    if (await tx.run(() => write({ ...c, functionName: 'cancel', args: [id] }))) onChange()
  }
  const approve = async () => {
    const ok = await tx.run(async () => {
      const auth = await guardianSign(client!, vault, action.approve(id))
      return write({ ...c, functionName: 'guardianApprove', args: [id, auth] })
    }, 'Önce güvenlik anahtarın (parmak izi / yüz / telefon), sonra cüzdanın onay isteyecek…')
    if (ok) onChange()
  }

  return (
    <li className="pending">
      <div className="pending-head">
        <strong>{avax(t.amount)}</strong>
        <span className="muted"> → {shortAddress(t.to)}</span>
      </div>
      <div>
        {t.needsGuardian ? (
          <span className="small warn">🔐 Güvenlik anahtarı onayı gerekiyor</span>
        ) : (
          <Countdown until={Number(t.executeAfter)} now={now} />
        )}
      </div>
      <div className="row">
        {!t.needsGuardian && (
          <button onClick={execute} disabled={!ready || tx.busy}>
            Şimdi gönder
          </button>
        )}
        <button onClick={approve} disabled={tx.busy} className={t.needsGuardian ? '' : 'secondary'}>
          Güvenlik anahtarıyla onayla
        </button>
        <button onClick={cancel} disabled={tx.busy} className="secondary">
          İptal et
        </button>
      </div>
      <TxStatus state={tx.state} success="Tamam ✓" />
    </li>
  )
}

/** "Bekleyenler": queued transfers with countdown, execute / cancel / guardian approve, plus a short history. */
export function Pending({ vault, refreshKey }: { vault: Address; refreshKey: number }) {
  const s = useVaultStatus(vault)
  const now = useNow()
  const count = Number(s.transferCount ?? 0n)
  const ids = Array.from({ length: count }, (_, i) => BigInt(i))
  const transfers = useReadContracts({
    contracts: ids.map((id) => ({ address: vault, abi: guardVaultAbi, functionName: 'getTransfer', args: [id] }) as const),
    query: { enabled: count > 0, refetchInterval: 8_000 },
  })

  useEffect(() => {
    s.refetch()
    transfers.refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  const all = ids
    .map((id, i) => ({ id, t: transfers.data?.[i]?.result as Transfer | undefined }))
    .filter((x): x is { id: bigint; t: Transfer } => !!x.t)
  const pending = all.filter((x) => x.t.status === 0).reverse()
  const history = all.filter((x) => x.t.status !== 0).reverse().slice(0, 8)

  const refresh = () => {
    s.refetch()
    transfers.refetch()
  }

  return (
    <>
      <section className="card">
        <h2>Bekleyen işlemler</h2>
        {s.frozen && <p className="warn small">Kasa donmuş: önce Güvenlik sekmesinden aç.</p>}
        {pending.length === 0 ? (
          <p className="muted">Bekleyen işlem yok.</p>
        ) : (
          <ul className="list">
            {pending.map(({ id, t }) => (
              <PendingItem key={String(id)} vault={vault} id={id} t={t} now={now} onChange={refresh} />
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section className="card">
          <h2>Geçmiş</h2>
          <ul className="list compact">
            {history.map(({ id, t }) => (
              <li key={String(id)}>
                {avax(t.amount)} → {shortAddress(t.to)} · <span className="muted">{STATUS[t.status]}</span>
                {t.approved && <span className="muted"> (anahtarla onaylandı)</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
