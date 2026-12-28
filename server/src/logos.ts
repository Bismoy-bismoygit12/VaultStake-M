import { q } from './db.js'

// VaultStake's own tokens are not listed on any exchange: never look these up,
// or a search would return an unrelated coin with the same ticker.
const IN_HOUSE = new Set(['MOSS', 'MUSD', 'SMUSD', 'FMUSD', 'STMUSD', 'CNPY', 'ROOT'])

const FOUND_TTL_DAYS = 30
const MISSING_TTL_HOURS = 24
const inFlight = new Map<string, Promise<string | null>>()

interface GeckoCoin { id: string; name: string; symbol: string; market_cap_rank: number | null; large?: string; thumb?: string }

// Lower is better: market-cap rank first; unranked bridged or chain-specific copies go last.
const score = (c: GeckoCoin) => (c.market_cap_rank ?? 1e9) + (/bridged|wormhole|\(/i.test(`${c.id} ${c.name}`) ? 1e9 : 0)

async function lookup(symbol: string): Promise<string | null> {
  const r = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (!r.ok) throw new Error(`CoinGecko ${r.status}`)
  const { coins = [] } = (await r.json()) as { coins?: GeckoCoin[] }
  const best = coins
    .filter(c => c.symbol?.toUpperCase() === symbol)
    .sort((a, b) => score(a) - score(b))[0]
  const url = best?.large || best?.thumb
  return url && url.startsWith('https://') ? url : null
}

function fetchAndCache(symbol: string) {
  let p = inFlight.get(symbol)
  if (!p) {
    p = lookup(symbol)
      .then(async url => {
        await q(`insert into coin_logos (symbol, url, fetched_at) values ($1, $2, now())
                 on conflict (symbol) do update set url = excluded.url, fetched_at = now()`, [symbol, url])
        return url
      })
      .catch(e => { console.warn(`Logo lookup failed for ${symbol}:`, (e as Error).message); return null }) // not cached: retried next time
      .finally(() => inFlight.delete(symbol))
    inFlight.set(symbol, p)
  }
  return p
}

/** Logo URL per symbol: an admin-set asset logo wins, then the cached CoinGecko image. */
export async function resolveLogos(symbols: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {}
  if (!symbols.length) return out

  const { rows: custom } = await q<{ symbol: string; logo: string }>(
    `select distinct on (upper(symbol)) upper(symbol) as symbol, logo from assets
     where logo is not null and upper(symbol) = any($1) order by upper(symbol), active desc, updated_at desc`, [symbols])
  for (const r of custom) out[r.symbol] = r.logo

  const rest = symbols.filter(s => !(s in out))
  const { rows: cached } = await q<{ symbol: string; url: string | null; fresh: boolean }>(
    `select symbol, url, fetched_at > now() - case when url is null then interval '${MISSING_TTL_HOURS} hours'
       else interval '${FOUND_TTL_DAYS} days' end as fresh
     from coin_logos where symbol = any($1)`, [rest])
  const cache = new Map(cached.map(r => [r.symbol, r]))

  const stale: string[] = []
  for (const s of rest) {
    if (IN_HOUSE.has(s)) { out[s] = null; continue }
    const c = cache.get(s)
    out[s] = c?.url ?? null
    if (!c || !c.fresh) stale.push(s)
  }

  // Look up what we don't have yet, a few at a time (CoinGecko's free tier rate-limits).
  for (let i = 0; i < stale.length; i += 4) {
    const batch = stale.slice(i, i + 4)
    const urls = await Promise.all(batch.map(fetchAndCache))
    batch.forEach((s, j) => { out[s] = urls[j] ?? out[s] })
  }
  return out
}
