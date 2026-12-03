import { useState } from 'react'
import { isAddress, type Address } from 'viem'
import { usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { guardVaultAbi } from './abi'
import { addressUrl } from './config'
import { shortAddress } from './format'
import { action, guardianSign } from './guardian'
import { TxStatus, useTx } from './tx'
import { useVaultStatus } from './useVault'

const GUARDIAN_NOTE = 'Önce güvenlik anahtarın (parmak izi / yüz / telefon), sonra cüzdanın onay isteyecek…'

/** "Güvenlik": unfreeze and trusted contacts, both signed by the guardian passkey. */
export function Security({ vault }: { vault: Address }) {
  const client = usePublicClient()
  const s = useVaultStatus(vault)
  const { mutateAsync: write } = useWriteContract()
  const payees = useReadContract({ address: vault, abi: guardVaultAbi, functionName: 'payees', query: { refetchInterval: 8_000 } })
  const unfreezeTx = useTx()
  const addTx = useTx()
  const [payee, setPayee] = useState('')
  const [label, setLabel] = useState('')
  const c = { address: vault, abi: guardVaultAbi } as const

  async function unfreeze() {
    const ok = await unfreezeTx.run(async () => {
      const auth = await guardianSign(client!, vault, action.unfreeze())
      return write({ ...c, functionName: 'guardianUnfreeze', args: [auth] })
    }, GUARDIAN_NOTE)
    if (ok) s.refetch()
  }

  async function addPayee() {
    if (!isAddress(payee.trim())) return
    const addr = payee.trim() as Address
    const ok = await addTx.run(async () => {
      const auth = await guardianSign(client!, vault, action.addPayee(addr))
      return write({ ...c, functionName: 'guardianAddPayee', args: [addr, label.trim(), auth] })
    }, GUARDIAN_NOTE)
    if (ok) {
      setPayee('')
      setLabel('')
      payees.refetch()
    }
  }

  const list = (payees.data ?? []) as readonly Address[]

  return (
    <>
      <section className="card">
        <h2>Kasa durumu</h2>
        {s.frozen ? (
          <>
            <p>
              <span className="pill frozen">🔴 Donduruldu</span>
            </p>
            <p className="muted small">Kasayı tekrar açmak için güvenlik anahtarınla onayla. Cüzdanın tek başına açamaz.</p>
            <button onClick={unfreeze} disabled={unfreezeTx.busy}>
              Güvenlik anahtarıyla kasayı aç
            </button>
          </>
        ) : (
          <p>
            <span className="pill open">🟢 Açık</span>
          </p>
        )}
        <TxStatus state={unfreezeTx.state} success="Kasa açıldı ✓" />
      </section>

      <section className="card">
        <h2>Kayıtlı kişiler</h2>
        <p className="muted small">
          Kayıtlı kişilere gönderim beklemeden gider. Birine ilk gönderimin tamamlanınca o kişi otomatik kaydedilir. Hemen
          eklemek için güvenlik anahtarın gerekir.
        </p>
        {list.length === 0 ? (
          <p className="muted">Henüz kayıtlı kişi yok.</p>
        ) : (
          <ul className="list compact">
            {list.map((a) => (
              <li key={a}>
                <a className="chainlink" href={addressUrl(a)} target="_blank" rel="noreferrer">
                  {shortAddress(a)} ↗
                </a>
              </li>
            ))}
          </ul>
        )}

        <label className="label">Adres</label>
        <div className="field wide">
          <input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="0x…" spellCheck={false} aria-label="Kişinin adresi" />
        </div>
        <label className="label">İsim (isteğe bağlı)</label>
        <div className="field wide">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="örn. Annem" aria-label="Kişinin adı" />
        </div>
        {payee && !isAddress(payee.trim()) && <p className="warn small">Bu geçerli bir adres değil.</p>}
        <div className="row">
          <button onClick={addPayee} disabled={!isAddress(payee.trim()) || addTx.busy}>
            Güvenlik anahtarıyla ekle
          </button>
        </div>
        <TxStatus state={addTx.state} success="Kişi eklendi ✓" />
      </section>
    </>
  )
}
