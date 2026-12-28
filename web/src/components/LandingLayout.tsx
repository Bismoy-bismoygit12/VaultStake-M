import { Link, Outlet } from '@tanstack/react-router'
import { TestnetNotice } from './TestnetNotice'
import { useEffect, useRef, useState } from 'react'
import { Logo } from './Logo'
import { ThemeSwitch } from './ThemeSwitch'
import { CmsLink, fill, useProtocol, useSection } from '../cms/content'
import { WalletProvider } from '../wallet'
import { ConnectModal } from './ConnectModal'
import { ConnectButton } from './ConnectButton'
import { TokenGlyph } from './TokenGlyph'
import { useSpotlight } from '../motion'

type NavLink = { label: string; note?: string; href: string }
type Column = { title: string; links: NavLink[] }


export function LandingLayout() {
  return (
    <WalletProvider>
      <LandingShell />
      <ConnectModal />
    </WalletProvider>
  )
}

type Opp = { name: string; action: string; symbol: string; logo?: string; rate: number | null }

function LandingShell() {
  useSpotlight()
  const [menu, setMenu] = useState(false)
  const [burger, setBurger] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const ddRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const p = useProtocol()
  const head = useSection('layout', 'header')
  const foot = useSection('layout', 'footer')
  const brand = useSection('settings', 'brand')
  const opps = useSection('earn', 'opportunities')
  const yieldLinks: NavLink[] = head.yieldLinks ?? []
  const vaults: Opp[] = (opps.rows ?? []).slice(0, 6)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    const onDoc = (e: MouseEvent) => { if (!ddRef.current?.contains(e.target as Node)) setMenu(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setBurger(false) } }
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('click', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('scroll', onScroll); document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey) }
  }, [])

  // Hover opens the Earn menu on mouse; click and keyboard work everywhere.
  const hoverOpen = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') { clearTimeout(closeTimer.current); setMenu(true) } }
  const hoverClose = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') closeTimer.current = setTimeout(() => setMenu(false), 160) }
  const links = (
    <>
      {head.stakeLabel && <CmsLink href={head.stakeHref} className="l-nav-link" onClick={() => setBurger(false)}>{fill(head.stakeLabel, p)}</CmsLink>}
      {head.swapLabel && <CmsLink href={head.swapHref} className="l-nav-link" onClick={() => setBurger(false)}>{fill(head.swapLabel, p)}</CmsLink>}
    </>
  )

  return (
    <div className="landing">
      <a href="#main" className="skip">Skip to content</a>
        <TestnetNotice />
      <header className={`l-head ${scrolled ? 'is-scrolled' : ''} ${burger ? 'is-open' : ''}`}>
        <Link to="/" className="brand" aria-label="VaultStake home"><Logo /></Link>
        {head.visible && (
          <nav className="l-nav" aria-label="Main">
            {yieldLinks.length + vaults.length > 0 && (
              <div className="dd" ref={ddRef} onPointerEnter={hoverOpen} onPointerLeave={hoverClose}>
                <button className="l-nav-link" aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu(m => !m)}>
                  {fill(head.yieldLabel, p)} <svg className="chev" viewBox="0 0 12 12"><path d="M3 4.5l3 3 3-3" /></svg>
                </button>
                {menu && (
                  <div className="mega" role="menu">
                    {yieldLinks.length > 0 && (
                      <div className="mega-col">
                        <span className="mega-label">Products</span>
                        {yieldLinks.map((l, i) => (
                          <CmsLink key={i} href={l.href} className="dd-item" onClick={() => setMenu(false)}>
                            <strong>{fill(l.label, p)}</strong>{l.note && <small>{fill(l.note, p)}</small>}
                          </CmsLink>
                        ))}
                      </div>
                    )}
                    {vaults.length > 0 && (
                      <div className="mega-col mega-vaults">
                        <span className="mega-label">Live rates</span>
                        {vaults.map((v, i) => (
                          <Link key={i} to="/app/earn" className="mega-vault" onClick={() => setMenu(false)}>
                            <TokenGlyph symbol={v.symbol} logo={v.logo} size={30} />
                            <span><strong>{fill(v.name, p)}</strong><small>{fill(v.action, p)}</small></span>
                            <b className="num">{v.rate == null ? '–' : `${Number(v.rate).toFixed(2)}%`}</b>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {links}
          </nav>
        )}
        <div className="l-actions">
          <ThemeSwitch />
          <span className="l-connect"><ConnectButton /></span>
          {head.visible && head.launchLabel && (
            <CmsLink href={head.launchHref} className="l-open">
              {fill(head.launchLabel, p)} <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 3l3 3-3 3" /></svg>
            </CmsLink>
          )}
          <button className="l-burger" aria-label="Menu" aria-expanded={burger} onClick={() => setBurger(b => !b)}><span /><span /></button>
        </div>
        {burger && (
          <div className="l-sheet">
            <CmsLink href="/app/earn" className="l-nav-link" onClick={() => setBurger(false)}>{fill(head.yieldLabel, p)}</CmsLink>
            {links}
            <div className="l-sheet-row"><ThemeSwitch /><ConnectButton /></div>
          </div>
        )}
      </header>
      <main id="main"><Outlet /></main>
      {foot.visible && (
        <footer className="l-foot">
          <div className="wrap l-foot-grid">
            <div className="l-foot-brand">
              <Logo />
              <p>{fill(foot.blurb, p)}</p>
            </div>
            {(foot.columns as Column[] ?? []).map((col, i) => (
              <nav key={i} aria-label={col.title}>
                <h4>{fill(col.title, p)}</h4>
                {(col.links ?? []).map((l, j) => <CmsLink key={j} href={l.href}>{fill(l.label, p)}</CmsLink>)}
              </nav>
            ))}
          </div>
          <div className="wrap l-foot-fine">
            <span>© {new Date().getFullYear()} <span className="cap">{brand.name}</span></span>
            <span>{fill(foot.fine, p)}</span>
          </div>
        </footer>
      )}
    </div>
  )
}
