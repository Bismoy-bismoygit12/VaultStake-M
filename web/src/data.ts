// Shared types and formatters. Coins and tokens come from the API (PostgreSQL), where admins add them
// by hand in /admin. Page copy and protocol figures live in the CMS (src/cms/schema.ts + /admin/pages).

export type AssetKind = 'coin' | 'token'

export interface Asset {
  id: string
  kind: AssetKind
  name: string
  symbol: string
  network: string
  contract: string | null
  decimals: number
  price: number
  change24h: number
  apy: number
  tvl: number
  active: boolean
  /** Admin-set logo URL; when empty the site finds the real coin logo by symbol. */
  logo?: string | null
  updatedAt?: string
}

export type Risk = 'Core' | 'Medium' | 'Advanced'

export interface Opportunity {
  id: string
  name: string
  action: string
  symbol: string
  network: string
  risk: Risk
  rate: number | null
  rate30: number | null
  tvl: number
  logo?: string
}

export const usd = (n: number, max = 2) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: max })

export const compact = (n: number) =>
  Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n).replace('K', 'K').toUpperCase()

export const compactUsd = (n: number) => '$' + compact(n)

export const pct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(2)}%`
