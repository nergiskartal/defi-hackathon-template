import { createConfig, http } from 'wagmi'
import { injected } from 'wagmi/connectors/injected'
import { chain } from './config'

export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: {
    [chain.id]: http('https://api.avax-test.network/ext/bc/C/rpc'),
  },
})

declare module 'wagmi' {
  interface Register {
    config: typeof wagmiConfig
  }
}
