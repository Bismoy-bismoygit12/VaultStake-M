import { useEffect } from 'react'
import { useSection } from '../cms/content'

export function Logo() {
  const brand = useSection<{ name: string; tagline: string }>('settings', 'brand')
  const name = brand.name || 'VaultStake'
  useEffect(() => {
    const pretty = name.charAt(0).toUpperCase() + name.slice(1)
    document.title = brand.tagline ? `${pretty} — ${brand.tagline}` : pretty
  }, [name, brand.tagline])
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-word">{name}</span>
    </span>
  )
}

/** The VaultStake mark: a honeycomb cell holding a V whose strands meet at one node, like a vault lock. */
export function LogoMark({ className = 'logo-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <path className="lm-cell" d="M16 2.2 27.9 9.1v13.8L16 29.8 4.1 22.9V9.1Z" />
      <path className="lm-v" d="M9.6 10.6 16 20.8l6.4-10.2" />
      <circle className="lm-node" cx="16" cy="20.8" r="2.7" />
    </svg>
  )
}
