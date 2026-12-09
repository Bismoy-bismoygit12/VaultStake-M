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
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 24V8l10 9 10-9v16" />
      </svg>
      <span className="logo-word">{name}</span>
    </span>
  )
}
