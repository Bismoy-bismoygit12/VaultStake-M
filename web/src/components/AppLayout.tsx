import { Link, Outlet } from '@tanstack/react-router'
import { TestnetNotice } from './TestnetNotice'
import { useEffect, useRef, useState } from 'react'
import { Logo } from './Logo'
import { ThemeSwitch } from './ThemeSwitch'
import { ConnectButton } from './ConnectButton'
import { ConnectModal } from './ConnectModal'
import { MobileWalletBar } from './MobileWallet'
import { ProductIcon } from './Art'
import { MatrixRain } from './MatrixRain'
import { WalletProvider } from '../wallet'
import { useSpotlight } from '../motion'

const tabs = [
  { to: '/app/portfolio', label: 'Portfolio', icon: 'stack' },
  { to: '/app/earn', label: 'Earn', icon: 'sprout' },
  { to: '/app/stake', label: 'Stake', icon: 'moss' },
  { to: '/app/convert', label: 'Swap', icon: 'swap' },
] as const

export function AppLayout() {
  useSpotlight()
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [])
  return (
    <WalletProvider>
      <div className="app">
        <div className="hex-field hex-fixed" aria-hidden="true" />
        <MatrixRain className="app-rain" />
        <a href="#main" className="skip">Skip to content</a>
        <TestnetNotice />
        <header className="a-head">
          <Link to="/" className="brand" aria-label="VaultStake home"><Logo /></Link>
          <nav className="a-tabs" aria-label="App">
            {tabs.map(t => (
              <Link key={t.to} to={t.to} className="a-tab" activeProps={{ className: 'active' }}>
                <ProductIcon kind={t.icon} /> <span>{t.label}</span>
              </Link>
            ))}
          </nav>
          <div className="a-actions" ref={ref}>
            <ConnectButton />
            <button className="round-btn" aria-label="More" aria-expanded={menu} onClick={() => setMenu(m => !m)}>
              <svg viewBox="0 0 16 16"><path d="M3 5h10M3 8h10M3 11h10" /></svg>
            </button>
            {menu && (
              <div className="dd-panel glass a-menu">
                <div className="a-menu-row"><span>Theme</span><ThemeSwitch /></div>
                <a href="#" className="dd-item"><strong>Docs</strong></a>
                <a href="#" className="dd-item"><strong>Help centre</strong></a>
                <a href="/admin" className="dd-item"><strong>Admin</strong></a>
              </div>
            )}
          </div>
        </header>
        <MobileWalletBar />
        <main id="main" className="a-main"><Outlet /></main>
      </div>
      <ConnectModal />
    </WalletProvider>
  )
}

export function PageIntro({ chips, title, text }: { chips: string[]; title: string; text: string }) {
  return (
    <header className="intro">
      <div className="chips enter e1">{chips.map(c => <span key={c} className="chip"><i />{c}</span>)}</div>
      <h1 className="enter e2">{title}</h1>
      <p className="enter e3">{text}</p>
    </header>
  )
}

export function RiskBar({ level }: { level: 'Core' | 'Medium' | 'Advanced' }) {
  const n = level === 'Core' ? 1 : level === 'Medium' ? 2 : 3
  return (
    <span className={`risk-bar r${n}`} title={`${level} risk`} aria-label={`${level} risk`}>
      <i /><i /><i />
    </span>
  )
}
