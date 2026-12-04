import { useState } from 'react'
import { isAddress, type Address } from 'viem'
import { usePublicClient } from 'wagmi'
import { guardVaultFactoryAbi } from './abi'
import { addressUrl, chain, FACTORY_ADDRESS } from './config'
import { shortAddress } from './format'
import { action } from './guardian'
import { GUARDIAN_NOTE, guardianRelay } from './relay'
import { TxStatus, useTx } from './tx'
import { lastVault, rememberLastVault, useVaultStatus } from './useVault'

/**
 * "Acil durum": freeze the vault with only the guardian passkey, no wallet.
 * For when the wallet (or the phone with the wallet) is stolen. The relayer pays the gas.
 */
export function Emergency() {
  const client = usePublicClient({ chainId: chain.id })
  const tx = useTx()
  const [input, setInput] = useState(lastVault)
  const [vault, setVault] = useState<Address | undefined>(() => (isAddress(lastVault()) ? (lastVault() as Address) : undefined))
  const [lookupError, setLookupError] = useState('')
  const s = useVaultStatus(vault)

  /** Accepts the vault address or the owner's wallet address (then takes that wallet's newest vault). */
  async function resolve(addr: Address): Promise<Address> {
    const vaults = await client!.readContract({
      address: FACTORY_ADDRESS,
      abi: guardVaultFactoryAbi,
      functionName: 'vaultsOf',
      args: [addr],
    })
    return vaults.length ? vaults[vaults.length - 1] : addr
  }

  async function freeze() {
    const raw = input.trim()
    if (!isAddress(raw)) return
    setLookupError('')
    let target: Address
    try {
      target = await resolve(raw as Address)
    } catch {
      setLookupError('Adres kontrol edilemedi, tekrar dene.')
      return
    }
    setVault(target)
    const ok = await tx.run(
      () => guardianRelay(client!, target, action.freeze(), { functionName: 'guardianFreeze' }),
      GUARDIAN_NOTE,
    )
    if (ok) {
      rememberLastVault(target)
      s.refetch()
    }
  }

  const valid = isAddress(input.trim())

  return (
    <section className="card">
      <h2>Acil durum: kasayı dondur</h2>
      <p className="muted small">
        Cüzdanın ya da telefonun çalındıysa buradan kasanı hemen dondur. Cüzdan gerekmez; sadece güvenlik anahtarın (parmak
        izi / yüz / telefon) yeter. İşlem ücretini aracı servis öder. Donmuş kasadan para çıkmaz; tekrar açmak için yine
        güvenlik anahtarın gerekir.
      </p>

      <label className="label">Kasa adresi ya da cüzdan adresin</label>
      <div className="field wide">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="0x…" spellCheck={false} aria-label="Kasa ya da cüzdan adresi" />
      </div>
      {input && !valid && <p className="warn small">Bu geçerli bir adres değil.</p>}
      {lookupError && <p className="warn small">{lookupError}</p>}

      {vault && (
        <p className="small">
          Kasa:{' '}
          <a className="chainlink" href={addressUrl(vault)} target="_blank" rel="noreferrer">
            {shortAddress(vault)} ↗
          </a>{' '}
          {s.frozen === true && <span className="pill frozen">🔴 Donduruldu</span>}
          {s.frozen === false && <span className="pill open">🟢 Açık</span>}
        </p>
      )}

      <button onClick={freeze} disabled={!valid || tx.busy || !client} className="big danger">
        Kasayı dondur (cüzdansız)
      </button>
      <TxStatus state={tx.state} success="Kasa donduruldu ✓" />
    </section>
  )
}
