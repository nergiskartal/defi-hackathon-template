import { useState } from 'react'
import { usePublicClient } from 'wagmi'
import { P256_PRECOMPILE } from './config'
import {
  createGuardianKey,
  isPasskeySupported,
  precompileInput,
  randomChallenge,
  signWithGuardian,
  type GuardianKey,
} from './passkey'

const STORAGE_KEY = 'guardvault.testKey'

function loadKey(): GuardianKey | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as GuardianKey) : null
  } catch {
    return null
  }
}

function saveKey(key: GuardianKey) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(key))
  } catch {
    /* storage unavailable: the key still works for this visit */
  }
}

type Result = { ok: boolean; text: string }

/**
 * First milestone on the live site: create a passkey, sign a random challenge with it,
 * and ask Avalanche's secp256r1 precompile on Fuji whether the signature is valid.
 * Nothing is sent on chain; the check is a read-only eth_call.
 */
export function PasskeyTest() {
  const client = usePublicClient()
  const [key, setKey] = useState<GuardianKey | null>(loadKey)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  if (!isPasskeySupported()) {
    return (
      <section className="card">
        <h2>Güvenlik anahtarı testi</h2>
        <p className="warn">Bu tarayıcı güvenlik anahtarlarını (passkey) desteklemiyor. Güncel Chrome, Safari veya Edge deneyin.</p>
      </section>
    )
  }

  async function create() {
    setBusy(true)
    setResult(null)
    try {
      const k = await createGuardianKey(`GuardVault güvenlik anahtarı ${new Date().toLocaleDateString('tr-TR')}`)
      setKey(k)
      saveKey(k)
      setResult({ ok: true, text: 'Güvenlik anahtarı oluşturuldu.' })
    } catch (e) {
      setResult({ ok: false, text: `Oluşturulamadı: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  async function testOnChain() {
    if (!key || !client) return
    setBusy(true)
    setResult(null)
    try {
      const auth = await signWithGuardian(randomChallenge(), key.credentialId)
      const { data } = await client.call({ to: P256_PRECOMPILE, data: precompileInput(auth, key) })
      const valid = !!data && BigInt(data) === 1n
      setResult(
        valid
          ? { ok: true, text: 'Avalanche imzanı doğruladı ✓ (secp256r1 precompile, Fuji)' }
          : { ok: false, text: 'Zincir imzayı kabul etmedi.' },
      )
    } catch (e) {
      setResult({ ok: false, text: `Test başarısız: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h2>Güvenlik anahtarı testi</h2>
      <p className="muted">
        Güvenlik anahtarı, parmak izin, yüzün ya da telefonundaki kilitle çalışır. Kasandaki büyük ve şüpheli işlemleri
        sadece o onaylayabilir. Bu test zincire işlem göndermez, ücret ödemezsin.
      </p>

      <div className="row">
        <button onClick={create} disabled={busy}>
          {key ? 'Yeni anahtar oluştur' : '1. Güvenlik anahtarı oluştur'}
        </button>
        <button onClick={testOnChain} disabled={busy || !key}>
          2. Zincirde test et
        </button>
      </div>

      {key && (
        <p className="muted small">
          Anahtar hazır · <code>{key.x.slice(0, 10)}…</code>
        </p>
      )}
      {busy && <p className="muted">Tarayıcının açtığı pencerede onay ver…</p>}
      {result && <p className={result.ok ? 'ok' : 'warn'}>{result.text}</p>}
    </section>
  )
}
