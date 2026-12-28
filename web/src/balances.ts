import { erc20Abi, formatUnits } from 'viem'
import { useQueries } from '@tanstack/react-query'
import { getBalance } from 'wagmi/actions'
import { useBalance, useReadContracts } from 'wagmi'
import type { Asset } from './data'
import { chains, networkChainId, testnetIds, wagmiConfig } from './wagmi'

export interface Holding { asset: Asset; amount: number | null; usd: number | null }

// Native coin symbol per chain, so a "coin" row (ETH, BNB, POL) maps to the chain's native balance.
const nativeSymbol = (id: number) => chains.find(c => c.id === id)?.nativeCurrency.symbol.toUpperCase()

/** Reads the connected wallet's real balance of every listed asset on EVM networks we support. */
export function useHoldings(address: `0x${string}` | null, assets: Asset[]) {
  const tokens = assets.filter(a => a.kind === 'token' && a.contract && networkChainId[a.network])
  const reads = useReadContracts({
    allowFailure: true,
    contracts: tokens.map(a => ({
      address: a.contract as `0x${string}`, abi: erc20Abi, functionName: 'balanceOf' as const,
      args: [address!] as const, chainId: networkChainId[a.network] as 1,
    })),
    query: { enabled: !!address && tokens.length > 0, refetchInterval: 30_000 },
  })

  // Native balances, one per chain that has a listed coin
  const coinChains = [...new Set(assets.filter(a => a.kind === 'coin').map(a => networkChainId[a.network]).filter(Boolean))] as number[]
  const n0 = useBalance({ address: address ?? undefined, chainId: coinChains[0] as 1, query: { enabled: !!address && coinChains.length > 0, refetchInterval: 30_000 } })
  const n1 = useBalance({ address: address ?? undefined, chainId: coinChains[1] as 1, query: { enabled: !!address && coinChains.length > 1, refetchInterval: 30_000 } })
  const n2 = useBalance({ address: address ?? undefined, chainId: coinChains[2] as 1, query: { enabled: !!address && coinChains.length > 2, refetchInterval: 30_000 } })
  const natives = [n0, n1, n2]

  const holdings: Holding[] = assets.map(asset => {
    const chain = networkChainId[asset.network]
    let amount: number | null = null
    if (asset.kind === 'token') {
      const i = tokens.indexOf(asset)
      const r = reads.data?.[i]
      if (r?.status === 'success') amount = Number(formatUnits(r.result as bigint, asset.decimals))
    } else if (chain && nativeSymbol(chain) === asset.symbol.toUpperCase()) {
      const b = natives[coinChains.indexOf(chain)]?.data
      if (b) amount = Number(formatUnits(b.value, b.decimals))
    }
    return { asset, amount, usd: amount == null ? null : amount * asset.price }
  })

  const total = holdings.reduce((s, h) => s + (h.usd ?? 0), 0)
  const loading = reads.isLoading || natives.some(n => n.isLoading)
  return { holdings, total, loading }
}

export const fmtAmount = (n: number | null) =>
  n == null ? '–' : n === 0 ? '0' : n < 0.0001 ? '<0.0001' : n.toLocaleString('en-US', { maximumFractionDigits: n < 1 ? 6 : 4 })

export interface WalletCoin { chainId: number; chain: string; symbol: string; amount: number; usd: number | null; testnet: boolean; current: boolean }

/**
 * The connected account's native coin on every network VaultStake knows, mainnets and testnets,
 * read straight from each chain. Keyed by address, so switching accounts in MetaMask reloads it.
 * Testnet coins have no market value, so they carry no USD figure.
 */
export function useWalletCoins(address: `0x${string}` | null, chainId: number | undefined, assets: Asset[]) {
  const results = useQueries({
    queries: chains.map(c => ({
      queryKey: ['native', address, c.id],
      queryFn: () => getBalance(wagmiConfig, { address: address!, chainId: c.id as 1 }),
      enabled: !!address,
      refetchInterval: c.id === chainId ? 15_000 : 60_000,
      retry: 1,
    })),
  })
  const priceOf = (sym: string) => assets.find(a => a.kind === 'coin' && a.symbol.toUpperCase() === sym)?.price ?? null
  const coins: WalletCoin[] = []
  chains.forEach((c, i) => {
    const b = results[i].data
    if (!b || b.value === 0n) return
    const amount = Number(formatUnits(b.value, b.decimals))
    const testnet = testnetIds.has(c.id)
    const price = testnet ? null : priceOf(c.nativeCurrency.symbol.toUpperCase())
    coins.push({ chainId: c.id, chain: c.name, symbol: c.nativeCurrency.symbol, amount, usd: price == null ? null : amount * price, testnet, current: c.id === chainId })
  })
  coins.sort((a, b) => Number(b.current) - Number(a.current) || Number(a.testnet) - Number(b.testnet) || (b.usd ?? 0) - (a.usd ?? 0))
  // The connected chain comes first even at zero, so the person sees we did read it.
  const cur = chains.find(c => c.id === chainId)
  const curRes = cur ? results[chains.indexOf(cur)] : undefined
  if (cur && curRes?.data && curRes.data.value === 0n) {
    coins.unshift({ chainId: cur.id, chain: cur.name, symbol: cur.nativeCurrency.symbol, amount: 0, usd: testnetIds.has(cur.id) ? null : 0, testnet: testnetIds.has(cur.id), current: true })
  }
  return { coins, loading: results.some(r => r.isLoading), refetch: () => results.forEach(r => r.refetch()) }
}
