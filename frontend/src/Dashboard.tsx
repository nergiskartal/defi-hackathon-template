import { useState } from 'react'
import { parseEther, type Address } from 'viem'
import { useSendTransaction, useWriteContract } from 'wagmi'
import { guardVaultAbi } from './abi'
import { addressUrl } from './config'
import { avax, duration, usd } from './format'
import { TxStatus, useTx } from './tx'
import { useVaultStatus } from './useVault'

/** "Kasam": balance, today's spending against the limit, deposit, and the freeze button. */
export function Dashboard({ vault }: { vault: Address }) {
  const s = useVaultStatus(vault)
  const { mutateAsync: write } = useWriteContract()
  const { mutateAsync: sendTx } = useSendTransaction()
  const depositTx = useTx()
  const freezeTx = useTx()
  const [amount, setAmount] = useState('0.05')

  const spent = s.spentToday ?? 0n
  const limit = s.dailyLimitUsd ?? 0n
  const pct = limit > 0n ? Math.min(100, Number((spent * 100n) / limit)) : 0

  async function deposit() {
    let value: bigint
    try {
      value = parseEther(amount.replace(',', '.'))
    } catch {
      return
    }
    if (await depositTx.run(() => sendTx({ to: vault, value }))) s.refetch()
  }

  async function freeze() {
    if (!confirm('Kasayı dondurmak istediğine emin misin? Tekrar açmak için güvenlik anahtarın gerekecek.')) return
    if (await freezeTx.run(() => write({ address: vault, abi: guardVaultAbi, functionName: 'freeze' }))) s.refetch()
  }

  return (
    <>
      <section className="card">
        <div className="status-row">
          <h2>Kasam</h2>
          {s.frozen === undefined ? null : s.frozen ? (
            <span className="pill frozen">🔴 Donduruldu</span>
          ) : (
            <span className="pill open">🟢 Açık</span>
          )}
        </div>

        <div className="balance">{avax(s.balance)}</div>
        <p className="muted">
          ≈ {s.priceOk === false ? 'fiyat şu an alınamıyor' : usd(s.balanceUsd)}{' '}
          <span className="small">(Chainlink AVAX/USD)</span>
        </p>

        <div className="meter" aria-label="Bugünkü harcama">
          <div className="meter-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="small">
          Bugün <strong>{usd(spent)}</strong> / {usd(limit)} harcandı
          {s.newPayeeDelay !== undefined && (
            <span className="muted"> · yeni kişiye bekleme: {duration(Number(s.newPayeeDelay))}</span>
          )}
        </p>
        <p className="small">
          <a className="chainlink" href={addressUrl(vault)} target="_blank" rel="noreferrer">
            Kasayı zincirde gör ↗
          </a>
        </p>
      </section>

      <section className="card">
        <h2>Para yatır</h2>
        <div className="row">
          <div className="field">
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Yatırılacak AVAX" />
            <span>AVAX</span>
          </div>
          <button onClick={deposit} disabled={depositTx.busy}>
            Yatır
          </button>
        </div>
        <TxStatus state={depositTx.state} success="Para kasana geldi ✓" />
      </section>

      <section className="card danger">
        <h2>Acil durum</h2>
        <p className="muted small">
          Cüzdanının çalındığından ya da bir dolandırıcıyla konuştuğundan şüpheleniyorsan kasayı dondur. Donmuş kasadan para
          çıkmaz. Açmak için güvenlik anahtarın gerekir.
        </p>
        <button className="big" onClick={freeze} disabled={freezeTx.busy || s.frozen}>
          {s.frozen ? 'Kasa donduruldu' : 'Kasayı dondur'}
        </button>
        <TxStatus state={freezeTx.state} success="Kasa donduruldu ✓" />
      </section>
    </>
  )
}
