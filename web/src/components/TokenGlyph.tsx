import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api'

// Real coin logos come from /api/logos (admin-set logo, else CoinGecko by symbol).
// Every icon on a page asks at once, so requests are gathered into one call per tick.
let pending = new Map<string, Array<(url: string | null) => void>>()
let timer: ReturnType<typeof setTimeout> | null = null

function flush() {
  const batch = pending
  pending = new Map()
  timer = null
  const symbols = [...batch.keys()]
  for (let i = 0; i < symbols.length; i += 40) {
    const chunk = symbols.slice(i, i + 40)
    api<{ logos: Record<string, string | null> }>(`/logos?symbols=${encodeURIComponent(chunk.join(','))}`)
      .then(r => chunk.forEach(s => batch.get(s)!.forEach(done => done(r.logos[s] ?? null))))
      .catch(() => chunk.forEach(s => batch.get(s)!.forEach(done => done(null))))
  }
}

function loadLogo(symbol: string) {
  return new Promise<string | null>(resolve => {
    const list = pending.get(symbol) ?? []
    list.push(resolve)
    pending.set(symbol, list)
    timer ??= setTimeout(flush, 0)
  })
}

export function useLogo(symbol: string) {
  const sym = symbol.trim().toUpperCase()
  const ok = /^[A-Z0-9.]{1,12}$/.test(sym)
  return useQuery({
    queryKey: ['logo', sym],
    queryFn: () => loadLogo(sym),
    enabled: ok,
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
  }).data ?? null
}

/** Coin icon: the real logo when one exists, otherwise VaultStake's generated mark. Pass `logo` to force a URL. */
export function TokenGlyph({ symbol, size = 32, logo }: { symbol: string; size?: number; logo?: string | null }) {
  const found = useLogo(symbol)
  const src = logo?.startsWith('https://') ? logo : found
  const [failed, setFailed] = useState<string | null>(null)

  if (src && failed !== src) {
    return (
      <span className="glyph glyph-img" style={{ width: size, height: size }} aria-hidden="true">
        <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} />
      </span>
    )
  }

  let h = 0
  for (const c of symbol) h = (h * 31 + c.charCodeAt(0)) % 360
  const turns = 3 + (h % 4)
  return (
    <span className="glyph" style={{ width: size, height: size, ['--rot' as string]: `${h}deg` }} aria-hidden="true">
      <svg viewBox="0 0 32 32">
        {Array.from({ length: turns }).map((_, i) => (
          <circle key={i} cx="16" cy="16" r={4 + i * (11 / turns)} strokeDasharray={`${6 + i * 3} ${3 + i}`} />
        ))}
      </svg>
      <b>{symbol.slice(0, 1)}</b>
    </span>
  )
}
