import { createConfig, fallback, http, type Transport } from 'wagmi'
import { defineChain, type Chain } from 'viem'
import {
  arbitrum, arbitrumSepolia, base, baseSepolia, bsc, bscTestnet, hardhat, hoodi, mainnet,
  optimism, optimismSepolia, polygon, polygonAmoy, sepolia,
} from 'wagmi/chains'
import { injected, metaMask } from 'wagmi/connectors'

export const mainnets = [mainnet, arbitrum, base, optimism, polygon, bsc] as const
export const testnets = [sepolia, hoodi, arbitrumSepolia, baseSepolia, optimismSepolia, polygonAmoy, bscTestnet] as const
// The local test chain (contracts/ `npx hardhat node`) only exists in development builds.
const builtIn = (import.meta.env.DEV ? [...mainnets, ...testnets, hardhat] : [...mainnets, ...testnets]) as unknown as readonly [...typeof mainnets, ...typeof testnets]
export const testnetIds = new Set<number>([...testnets.map(c => c.id), hardhat.id])

// A keyless public RPC first, the chain's own default as backup.
const rpc = (url?: string) => (url ? fallback([http(url), http()]) : http())

const baseOpts = {
  chains: builtIn,
  // MetaMask first; the generic one covers any other wallet that injects window.ethereum.
  // Desktop: the browser extension. Phone without a wallet: MetaMask's connector opens the MetaMask app, which asks
  // to approve the connection (and every transaction) and then returns to the site.
  connectors: [injected({ target: 'metaMask' }), injected(), metaMask({ dapp: { name: 'VaultStake', url: typeof location === 'undefined' ? undefined : location.origin } })],
  transports: {
    [mainnet.id]: rpc('https://ethereum-rpc.publicnode.com'),
    [arbitrum.id]: rpc('https://arbitrum-one-rpc.publicnode.com'),
    [base.id]: rpc('https://base-rpc.publicnode.com'),
    [optimism.id]: rpc('https://optimism-rpc.publicnode.com'),
    [polygon.id]: rpc('https://polygon-bor-rpc.publicnode.com'),
    [bsc.id]: rpc('https://bsc-rpc.publicnode.com'),
    [sepolia.id]: rpc('https://ethereum-sepolia-rpc.publicnode.com'),
    [hoodi.id]: rpc('https://ethereum-hoodi-rpc.publicnode.com'),
    [arbitrumSepolia.id]: rpc('https://arbitrum-sepolia-rpc.publicnode.com'),
    [baseSepolia.id]: rpc('https://base-sepolia-rpc.publicnode.com'),
    [optimismSepolia.id]: rpc('https://optimism-sepolia-rpc.publicnode.com'),
    [polygonAmoy.id]: rpc('https://polygon-amoy-bor-rpc.publicnode.com'),
    [bscTestnet.id]: rpc('https://bsc-testnet-rpc.publicnode.com'),
  },
}
if (import.meta.env.DEV) (baseOpts.transports as Record<number, Transport>)[hardhat.id] = http('http://127.0.0.1:8545')
const baseConfig = createConfig(baseOpts)

// Network names admins pick in /admin/assets, mapped to EVM chain ids.
export const networkChainId: Record<string, number | undefined> = {
  Ethereum: mainnet.id,
  'Arbitrum One': arbitrum.id,
  Base: base.id,
  Optimism: optimism.id,
  Polygon: polygon.id,
  'BNB Chain': bsc.id,
  Sepolia: sepolia.id,
  Hoodi: hoodi.id,
  'Arbitrum Sepolia': arbitrumSepolia.id,
  'Base Sepolia': baseSepolia.id,
  'OP Sepolia': optimismSepolia.id,
  'Polygon Amoy': polygonAmoy.id,
  'BNB Testnet': bscTestnet.id,
}
export const NETWORKS = [...Object.keys(networkChainId), 'Bitcoin']

/** A network an admin added in /admin/networks. */
export interface CustomNetwork {
  id: string; name: string; chainId: number; rpcUrl: string; symbol: string; decimals: number
  explorerUrl: string | null; logo: string | null; testnet: boolean; enabled: boolean
}

export const toChain = (n: CustomNetwork): Chain => defineChain({
  id: n.chainId, name: n.name, testnet: n.testnet,
  nativeCurrency: { name: n.symbol, symbol: n.symbol, decimals: n.decimals },
  rpcUrls: { default: { http: [n.rpcUrl] } },
  ...(n.explorerUrl ? { blockExplorers: { default: { name: n.name, url: n.explorerUrl } } } : {}),
})

// Filled once at startup from /api/networks, before the app renders (see main.tsx).
export let chains: readonly Chain[] = builtIn
export let wagmiConfig = baseConfig
export let customNetworks: CustomNetwork[] = []

export async function loadNetworks() {
  try {
    const r = await fetch('/api/networks', { signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(4000) : undefined })
    const { networks } = await r.json() as { networks: CustomNetwork[] }
    const extra = networks.filter(n => !builtIn.some(c => c.id === n.chainId))
    if (!extra.length) return
    customNetworks = extra
    chains = [...builtIn, ...extra.map(toChain)]
    for (const n of extra) {
      if (n.testnet) testnetIds.add(n.chainId)
      networkChainId[n.name] = n.chainId
      if (!NETWORKS.includes(n.name)) NETWORKS.splice(NETWORKS.length - 1, 0, n.name)
    }
    const transports: Record<number, Transport> = { ...baseOpts.transports }
    for (const n of extra) transports[n.chainId] = http(n.rpcUrl)
    wagmiConfig = createConfig({ ...baseOpts, chains: chains as unknown as typeof builtIn, transports: transports as typeof baseOpts.transports })
  } catch {
    // API down: the built-in networks still work.
  }
}

declare module 'wagmi' {
  interface Register { config: typeof baseConfig }
}
