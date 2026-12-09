import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { compact, usd } from '../data'
import { sectionDef } from './schema'

export type ContentMap = Record<string, Record<string, { data: Record<string, unknown>; updatedAt: string }>>

export const CONTENT_POLL_MS = 15_000

export function useContent() {
  return useQuery({
    queryKey: ['content'],
    queryFn: async (): Promise<ContentMap> => {
      const r = await fetch('/api/content', { credentials: 'same-origin' })
      if (!r.ok) throw new Error('Could not load site content')
      return (await r.json()).content
    },
    refetchInterval: CONTENT_POLL_MS,
    staleTime: 5_000,
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>

/** Section content: the admin's saved version over the built-in defaults. `visible` is false when hidden in the CMS. */
export function useSection<T extends Loose = Loose>(page: string, section: string): T & { visible: boolean } {
  const { data } = useContent()
  const def = sectionDef(page, section)
  const saved = data?.[page]?.[section]?.data ?? {}
  return { ...(def?.defaults ?? {}), ...saved, visible: saved.visible !== false } as T & { visible: boolean }
}

export type Protocol = {
  savingsRate: number; stakedRate: number; fixedRate: number; vaultsUpTo: number; musdSupply: number; musdCollateral: number
  smusdSupply: number; stmusdSupply: number; mossPrice: number; mossMcap: number; mossStakeRate: number; years: number
}
export const useProtocol = () => useSection<Protocol>('settings', 'protocol')

export type StatFormat = 'percent' | 'compact' | 'usd-compact' | 'usd-price' | 'plain'
export function formatValue(n: number, f: string | undefined): string {
  if (!Number.isFinite(n)) return '–'
  switch (f) {
    case 'percent': return n.toFixed(2) + '%'
    case 'compact': return compact(n)
    case 'usd-compact': return '$' + compact(n)
    case 'usd-price': return usd(n, 4)
    default: return String(+n.toFixed(6))
  }
}

/** Fills {key} and {key:format} placeholders from the protocol figures. */
export function fill(text: unknown, p: Loose): string {
  return String(text ?? '').replace(/\{(\w+)(?::([\w-]+))?\}/g, (m, k: string, f?: string) => {
    const v = p[k]
    if (v == null || v === '') return m
    return f ? formatValue(Number(v), f) : String(v)
  })
}

/** A stat value as a number, for count-up animations. */
export const toNumber = (value: unknown, p: Loose) => {
  const n = parseFloat(fill(value, p).replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** Only links that are safe to put in an href: site paths, in-page anchors, http(s) and mailto. */
export function safeHref(h: unknown): string {
  const s = String(h ?? '').trim()
  if (s.startsWith('/') && !s.startsWith('//')) return s
  if (s.startsWith('#')) return s
  if (/^(https?:|mailto:)/i.test(s)) return s
  return '#'
}

/** Renders a CMS link: client-side navigation for site paths, a normal link (new tab) for other sites. */
export function CmsLink({ href, children, ...rest }: { href: unknown; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const h = safeHref(href)
  if (h.startsWith('/') && !h.startsWith('/admin')) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return <Link to={h as any} {...(rest as any)}>{children}</Link>
  }
  const external = /^https?:/i.test(h)
  return <a href={h} {...rest} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>{children}</a>
}
