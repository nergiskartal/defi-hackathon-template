import { useState } from 'react'
import { isAddress, parseEther, parseEventLogs, zeroAddress, type Address } from 'viem'
import { useReadContracts, useWriteContract } from 'wagmi'
import { guardVaultAbi } from './abi'
import { avax, duration, shortAddress, usd } from './format'
import { TxStatus, useTx } from './tx'
import { useVaultStatus } from './useVault'

type Outcome = { kind: 'sent' } | { kind: 'queued'; reason: string; executeAfter: bigint; needsGuardian: boolean }

const REASON_TEXT: Record<string, string> = {
  'new-payee': 'Bu kişiye ilk kez gönderiyorsun.',
  'over-daily-limit': 'Günlük harcama sınırını aşıyor.',
  'new-payee+over-daily-limit': 'Bu kişiye ilk kez gönderiyorsun ve günlük sınırı aşıyor.',
  'price-feed-unavailable': 'Fiyat şu an alınamıyor; güvenlik için onay gerekiyor.',
}

/** "Gönder": checks the recipient as you type (lookalike, trusted), shows what will happen, then send(). */
export function Send({ vault, onDone }: { vault: Address; onDone: () => void }) {
  const s = useVaultStatus(vault)
  const { mutateAsync: write } = useWriteContract()
  const tx = useTx()
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('0.05')
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const validTo = isAddress(to.trim()) ? (to.trim() as Address) : undefined
  let wei: bigint | undefined
  try {
    wei = amount.trim() ? parseEther(amount.replace(',', '.')) : undefined
  } catch {
    wei = undefined
  }

  const c = { address: vault, abi: guardVaultAbi } as const
  const checks = useReadContracts({
    contracts: [
      { ...c, functionName: 'lookalikeOf', args: [validTo ?? zeroAddress] },
      { ...c, functionName: 'trusted', args: [validTo ?? zeroAddress] },
      { ...c, functionName: 'usdValue', args: [wei ?? 0n] },
    ],
    query: { enabled: !!validTo || !!wei },
  })
  const twin = checks.data?.[0]?.result as Address | undefined
  const isTrusted = checks.data?.[1]?.result as boolean | undefined
  const value = checks.data?.[2]?.result as readonly [bigint, boolean] | undefined
  const usdAmount = value?.[1] ? value[0] : undefined

  const lookalike = !!validTo && !!twin && twin !== zeroAddress && !isTrusted
  const tooMuch = wei !== undefined && s.balance !== undefined && wei > s.balance
  const overLimit =
    usdAmount !== undefined && s.spentToday !== undefined && s.dailyLimitUsd !== undefined
      ? s.spentToday + usdAmount > s.dailyLimitUsd
      : value?.[1] === false

  let forecast = ''
  if (validTo && wei && !lookalike && !tooMuch && isTrusted !== undefined) {
    if (isTrusted && !overLimit) forecast = 'Kayıtlı kişi, sınırın içinde: hemen gidecek.'
    else if (!isTrusted && !overLimit)
      forecast = `Yeni kişi: ${duration(Number(s.newPayeeDelay ?? 0n))} bekleyecek, bu sürede iptal edebilirsin.`
    else if (isTrusted) forecast = 'Günlük sınırı aşıyor: güvenlik anahtarınla onaylaman gerekecek.'
    else forecast = `Yeni kişi ve günlük sınırı aşıyor: güvenlik anahtarı onayı gerekecek.`
  }

  async function send() {
    if (!validTo || !wei) return
    setOutcome(null)
    const receipt = await tx.run(() =>
      write({ address: vault, abi: guardVaultAbi, functionName: 'send', args: [validTo, wei!] }),
    )
    if (!receipt) return
    const logs = parseEventLogs({ abi: guardVaultAbi, logs: receipt.logs })
    const queued = logs.find((l) => l.eventName === 'Queued')
    if (queued && queued.eventName === 'Queued') {
      setOutcome({
        kind: 'queued',
        reason: queued.args.reason,
        executeAfter: queued.args.executeAfter,
        needsGuardian: queued.args.needsGuardian,
      })
    } else {
      setOutcome({ kind: 'sent' })
    }
    s.refetch()
    onDone()
  }

  return (
    <section className="card">
      <h2>Gönder</h2>
      <p className="muted small">Kasada: {avax(s.balance)}</p>

      <label className="label">Alıcının adresi</label>
      <div className="field wide">
        <input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="0x ile başlayan adres"
          spellCheck={false}
          autoComplete="off"
          aria-label="Alıcı adresi"
        />
      </div>
      {to && !validTo && <p className="warn small">Bu geçerli bir adres değil.</p>}
      {lookalike && (
        <p className="warn">
          ⚠️ Bu adres, kayıtlı kişin <code>{shortAddress(twin)}</code> adresine çok benziyor ama aynı değil. Dolandırıcılar
          böyle sahte adresler kullanır. Gönderim engellenecek.
        </p>
      )}
      {validTo && isTrusted && <p className="ok small">Kayıtlı kişi ✓</p>}

      <label className="label">Miktar</label>
      <div className="row">
        <div className="field">
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Miktar AVAX" />
          <span>AVAX</span>
        </div>
        <span className="muted">≈ {usdAmount !== undefined ? usd(usdAmount) : '…'}</span>
      </div>
      {tooMuch && <p className="warn small">Kasada bu kadar para yok.</p>}
      {s.frozen && <p className="warn small">Kasa donmuş; önce Güvenlik sekmesinden aç.</p>}

      {forecast && <p className="forecast">{forecast}</p>}

      <button onClick={send} disabled={!validTo || !wei || lookalike || !!tooMuch || !!s.frozen || tx.busy}>
        Gönder
      </button>
      <TxStatus state={tx.state} success="İşlem tamam ✓" />

      {outcome?.kind === 'sent' && <p className="ok">Para gönderildi.</p>}
      {outcome?.kind === 'queued' && (
        <div className="notice">
          <strong>İşlem bekletmeye alındı.</strong>
          <p className="small">{REASON_TEXT[outcome.reason] ?? outcome.reason}</p>
          <p className="small">
            {outcome.needsGuardian
              ? 'Göndermek için Bekleyenler sekmesinden güvenlik anahtarınla onayla.'
              : 'Bekleme süresi dolunca Bekleyenler sekmesinden “Şimdi gönder”e bas. İstemiyorsan iptal et.'}
          </p>
        </div>
      )}
    </section>
  )
}
