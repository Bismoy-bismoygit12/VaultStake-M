import { useEffect, useRef } from 'react'
import { useWallet } from '../wallet'

export const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

/** A link that opens this page inside the MetaMask app's own browser, asking to connect as soon as it loads. */
export function metaMaskAppLink() {
  const u = new URL(location.href)
  if (!u.pathname.startsWith('/app')) u.pathname = '/app/earn'
  u.searchParams.set('connect', '1')
  return `https://metamask.app.link/dapp/${u.host}${u.pathname}${u.search}`
}

/**
 * On a phone: without a wallet, a bar that opens the site in MetaMask; inside MetaMask's browser, a bar that connects.
 * Arriving from the MetaMask link (?connect=1) asks to connect straight away.
 */
export function MobileWalletBar() {
  const w = useWallet()
  const asked = useRef(false)
  const fromLink = new URLSearchParams(location.search).get('connect') === '1'

  useEffect(() => {
    if (!fromLink || asked.current || !w.hasMetaMask || w.status === 'connected') return
    asked.current = true
    const u = new URL(location.href); u.searchParams.delete('connect'); history.replaceState(history.state, '', u)
    w.connect('metaMask')
  }, [fromLink, w])

  if (!isPhone() || w.status === 'connected') return null
  if (w.hasInjected) {
    return (
      <div className="mobile-wallet">
        <span>Connect your wallet to supply and withdraw.</span>
        <button className="btn btn-primary" onClick={() => w.connect(w.hasMetaMask ? 'metaMask' : 'injected')} disabled={w.status === 'connecting'}>
          {w.status === 'connecting' ? 'Approve in wallet…' : 'Connect wallet'}
        </button>
      </div>
    )
  }
  return (
    <div className="mobile-wallet">
      <span>Connect with the MetaMask app to supply and withdraw.</span>
      <button className="btn btn-primary" onClick={() => w.connect('metaMask')} disabled={w.status === 'connecting'}>
        {w.status === 'connecting' ? 'Approve in MetaMask…' : 'Connect MetaMask'}
      </button>
    </div>
  )
}
