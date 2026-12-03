import { useState } from 'react'
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi'
import { chain } from './config'
import { PasskeyTest } from './PasskeyTest'

type Tab = 'kasam' | 'gonder' | 'bekleyen' | 'guvenlik' | 'test'

const TABS: { id: Tab; label: string }[] = [
  { id: 'kasam', label: 'Kasam' },
  { id: 'gonder', label: 'Gönder' },
  { id: 'bekleyen', label: 'Bekleyenler' },
  { id: 'guvenlik', label: 'Güvenlik' },
  { id: 'test', label: 'Anahtar testi' },
]

function Wallet() {
  const { address, chainId, isConnected } = useAccount()
  const { connect, connectors, isPending } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChain } = useSwitchChain()

  if (!isConnected) {
    const injected = connectors[0]
    return (
      <button onClick={() => injected && connect({ connector: injected })} disabled={isPending || !injected}>
        {isPending ? 'Bağlanıyor…' : 'Cüzdanı bağla'}
      </button>
    )
  }
  if (chainId !== chain.id) {
    return <button onClick={() => switchChain({ chainId: chain.id })}>Fuji ağına geç</button>
  }
  return (
    <div className="wallet">
      <span className="dot" /> {address?.slice(0, 6)}…{address?.slice(-4)}
      <button className="link" onClick={() => disconnect()}>
        Çıkış
      </button>
    </div>
  )
}

export function App() {
  const [tab, setTab] = useState<Tab>('test')

  return (
    <div className="app">
      <header>
        <div className="brand">
          <span className="logo">🛡️</span> GuardVault
        </div>
        <Wallet />
      </header>

      <p className="tagline">Paranı dolandırıcılara karşı koruyan kasa.</p>

      <nav>
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'tab active' : 'tab'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'test' ? (
          <PasskeyTest />
        ) : (
          <section className="card">
            <h2>{TABS.find((t) => t.id === tab)?.label}</h2>
            <p className="muted">Bu bölüm hazırlanıyor.</p>
          </section>
        )}
      </main>

      <footer className="muted small">Avalanche Fuji test ağı · test parası kullanılır</footer>
    </div>
  )
}
