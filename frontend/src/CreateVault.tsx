import { useState } from 'react'
import { parseEther } from 'viem'
import { useBalance, useWriteContract } from 'wagmi'
import { guardVaultFactoryAbi } from './abi'
import { DEFAULT_DAILY_LIMIT_USD, DEFAULT_NEW_PAYEE_DELAY, FACTORY_ADDRESS } from './config'
import { avax, duration } from './format'
import { createGuardianKey, type GuardianKey } from './passkey'
import { TxStatus, friendlyError, useTx } from './tx'
import { loadPendingGuardian, rememberGuardian, savePendingGuardian } from './useVault'
import type { Address } from 'viem'

/** "Kasa aç": create the guardian passkey, then deploy a vault through the factory. */
export function CreateVault({ owner, onCreated }: { owner: Address; onCreated: () => Promise<unknown> }) {
  const wallet = useBalance({ address: owner })
  const { mutateAsync: write } = useWriteContract()
  const tx = useTx()

  const [guardian, setGuardian] = useState<GuardianKey | null>(loadPendingGuardian)
  const [keyError, setKeyError] = useState<string | null>(null)
  const [creatingKey, setCreatingKey] = useState(false)
  const [deposit, setDeposit] = useState('0.15')

  let depositWei: bigint | null = null
  try {
    depositWei = deposit.trim() === '' ? 0n : parseEther(deposit.replace(',', '.'))
  } catch {
    depositWei = null
  }
  const tooMuch = depositWei !== null && wallet.data && depositWei > wallet.data.value

  async function makeKey() {
    setCreatingKey(true)
    setKeyError(null)
    try {
      const key = await createGuardianKey('GuardVault kasa güvenlik anahtarı')
      setGuardian(key)
      savePendingGuardian(key)
    } catch (e) {
      setKeyError(friendlyError(e))
    } finally {
      setCreatingKey(false)
    }
  }

  async function openVault() {
    if (!guardian || depositWei === null) return
    const ok = await tx.run(() =>
      write({
        address: FACTORY_ADDRESS,
        abi: guardVaultFactoryAbi,
        functionName: 'createVault',
        args: [guardian.x, guardian.y, BigInt(Math.round(DEFAULT_DAILY_LIMIT_USD * 1e8)), BigInt(DEFAULT_NEW_PAYEE_DELAY)],
        value: depositWei!,
      }),
    )
    if (ok) {
      const result = (await onCreated()) as { data?: readonly Address[] } | undefined
      const list = result?.data
      if (list?.length) rememberGuardian(list[list.length - 1], guardian)
      savePendingGuardian(null)
    }
  }

  return (
    <section className="card">
      <h2>Kasanı aç</h2>
      <p className="muted">
        Kasan, paranı tutan ve kurallarla koruyan küçük bir akıllı sözleşmedir. Bir kez açarsın, sonra her şey buradan yönetilir.
      </p>

      <ol className="steps">
        <li className={guardian ? 'done' : ''}>
          <strong>Güvenlik anahtarı</strong>
          <p className="muted small">
            Telefonunda ya da bu bilgisayarda, parmak izi veya yüzünle açılan bir anahtar. Şüpheli işlemleri sadece o
            onaylayabilir. En iyisi: açılan pencerede “başka bir cihaz” seçip telefonunla QR okut.
          </p>
          {guardian ? (
            <p className="ok small">Anahtar hazır ✓</p>
          ) : (
            <button onClick={makeKey} disabled={creatingKey}>
              {creatingKey ? 'Onay bekleniyor…' : 'Güvenlik anahtarı oluştur'}
            </button>
          )}
          {keyError && <p className="warn small">{keyError}</p>}
        </li>

        <li>
          <strong>Kurallar</strong>
          <ul className="rules small">
            <li>Günlük harcama sınırı: <strong>${DEFAULT_DAILY_LIMIT_USD.toLocaleString('tr-TR')}</strong>. Üstü için güvenlik anahtarı onayı gerekir.</li>
            <li>Yeni bir kişiye ilk gönderim <strong>{duration(DEFAULT_NEW_PAYEE_DELAY)}</strong> bekler; bu sürede iptal edebilirsin.</li>
            <li>Kayıtlı bir kişiye benzeyen sahte adreslere gönderim engellenir.</li>
            <li>Kasayı sen dondurabilirsin; çözmek için güvenlik anahtarı gerekir.</li>
          </ul>
        </li>

        <li>
          <strong>Kasaya ilk para</strong>
          <div className="field">
            <input
              inputMode="decimal"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              aria-label="Yatırılacak AVAX"
            />
            <span>AVAX</span>
          </div>
          <p className="muted small">Cüzdanında: {avax(wallet.data?.value)}</p>
          {depositWei === null && <p className="warn small">Geçerli bir miktar yaz (örnek: 0.15).</p>}
          {tooMuch && <p className="warn small">Cüzdanında bu kadar AVAX yok.</p>}
        </li>
      </ol>

      <button onClick={openVault} disabled={!guardian || depositWei === null || !!tooMuch || tx.busy}>
        Kasamı aç
      </button>
      <TxStatus state={tx.state} success="Kasan açıldı ✓" />
    </section>
  )
}
