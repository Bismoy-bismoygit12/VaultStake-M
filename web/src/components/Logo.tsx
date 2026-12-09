import { useEffect } from 'react'
import { useSection } from '../cms/content'

export function Logo() {
  const brand = useSection<{ name: string; tagline: string }>('settings', 'brand')
  const name = brand.name || 'mosswire'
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

/** The Mosswire mark: a honeycomb cell holding an M whose strands meet at one node, like a wire junction. */
export function LogoMark({ className = 'logo-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <path className="lm-cell" d="M16 2.2 27.9 9.1v13.8L16 29.8 4.1 22.9V9.1Z" />
      <path className="lm-m" d="M10 21.4V11.2l6 6.3 6-6.3v10.2" />
      <circle className="lm-node" cx="16" cy="17.5" r="2" />
    </svg>
  )
}
