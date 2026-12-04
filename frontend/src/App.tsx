import { useState, type ReactNode } from 'react'
import type { Address } from 'viem'
import { Send } from './Send'
import { Pending } from './Pending'
import { Security } from './Security'
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi'
import { chain } from './config'
import { PasskeyTest } from './PasskeyTest'
import { CreateVault } from './CreateVault'
import { Dashboard } from './Dashboard'
import { Emergency } from './Emergency'
import { useMyVault } from './useVault'

type Tab = 'kasam' | 'gonder' | 'bekleyen' | 'guvenlik' | 'acil' | 'test'

const TABS: { id: Tab; label: string }[] = [
  { id: 'kasam', label: 'Kasam' },
  { id: 'gonder', label: 'Gönder' },
  { id: 'bekleyen', label: 'Bekleyenler' },
  { id: 'guvenlik', label: 'Güvenlik' },
  { id: 'acil', label: 'Acil durum' },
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

/** Shows `children(vault)` once a wallet on Fuji with a vault is connected; otherwise the right next step. */
function VaultGate({ children }: { children: (vault: Address) => ReactNode }) {
  const { isConnected, chainId } = useAccount()
  const { owner, vault, isLoading, refetch } = useMyVault()

  if (!isConnected || !owner) {
    return (
      <section className="card">
        <h2>Hoş geldin</h2>
        <p className="muted">Başlamak için sağ üstten cüzdanını bağla.</p>
      </section>
    )
  }
  if (chainId !== chain.id) {
    return (
      <section className="card">
        <p className="muted">Sağ üstten Fuji test ağına geç.</p>
      </section>
    )
  }
  if (isLoading) return <p className="muted">Kasan aranıyor…</p>
  if (!vault) return <CreateVault owner={owner} onCreated={refetch} />
  return <>{children(vault)}</>
}

export function App() {
  const [tab, setTab] = useState<Tab>('kasam')
  const [refreshKey, setRefreshKey] = useState(0)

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
        ) : tab === 'acil' ? (
          <Emergency />
        ) : (
          <VaultGate>
            {(vault) =>
              tab === 'kasam' ? (
                <Dashboard vault={vault} />
              ) : tab === 'gonder' ? (
                <Send vault={vault} onDone={() => setRefreshKey((k) => k + 1)} />
              ) : tab === 'bekleyen' ? (
                <Pending vault={vault} refreshKey={refreshKey} />
              ) : (
                <Security vault={vault} />
              )
            }
          </VaultGate>
        )}
      </main>

      <footer className="muted small">Avalanche Fuji test ağı · test parası kullanılır</footer>
    </div>
  )
}
