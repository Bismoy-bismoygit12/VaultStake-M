import type { ReactNode } from 'react'
import { CmsLink } from '../cms/content'

/** CTA with the arrow tile on the right, in two weights: solid gradient or glass. `to` can be a site path or a full URL. */
export function ArrowButton({ to, children, variant = 'solid', onClick }: {
  to?: unknown; children: ReactNode; variant?: 'solid' | 'glass'; onClick?: () => void
}) {
  const inner = (
    <>
      <span>{children}</span>
      <span className="arrow-tile" aria-hidden="true">
        <svg viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
      </span>
    </>
  )
  if (to) return <CmsLink href={to} className={`arrow-btn ab-${variant}`}>{inner}</CmsLink>
  return <button type="button" className={`arrow-btn ab-${variant}`} onClick={onClick}>{inner}</button>
}
