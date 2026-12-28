import { useEffect, useRef } from 'react'
import { useWallet } from '../wallet'
import { isPhone, metaMaskAppLink } from './MobileWallet'

export function ConnectModal() {
  const w = useWallet()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (w.modalOpen && !d.open) d.showModal()
    if (!w.modalOpen && d.open) d.close()
  }, [w.modalOpen])

  return (
    <dialog ref={ref} className="modal" onClose={w.closeModal} onClick={e => e.target === ref.current && w.closeModal()}>
      <div className="modal-body">
        <header className="modal-head">
          <h2>Connect a wallet</h2>
          <button className="icon-btn" onClick={w.closeModal} aria-label="Close">×</button>
        </header>
        <p className="muted">VaultStake never holds your keys. Your wallet signs every deposit and withdrawal.</p>
        {w.hasMetaMask ? (
          <button className="wallet-option" onClick={() => w.connect('metaMask')} disabled={w.status === 'connecting'} aria-busy={w.status === 'connecting' || undefined}>
            <MetaMaskMark />
            <span>
              <strong>MetaMask</strong>
              <small>{w.status === 'connecting' ? 'Waiting for approval in MetaMask…' : 'Browser extension'}</small>
            </span>
            {w.status === 'connecting' && <span className="spinner" aria-hidden="true" />}
          </button>
        ) : isPhone() ? (
          <>
            <button className="wallet-option" onClick={() => w.connect('metaMask')} disabled={w.status === 'connecting'} aria-busy={w.status === 'connecting' || undefined}>
              <MetaMaskMark />
              <span>
                <strong>MetaMask app</strong>
                <small>{w.status === 'connecting' ? 'Approve in the MetaMask app, then come back here…' : 'Opens MetaMask to approve, then brings you back'}</small>
              </span>
              {w.status === 'connecting' && <span className="spinner" aria-hidden="true" />}
            </button>
            <a className="wallet-option" href={metaMaskAppLink()}>
              <MetaMaskMark />
              <span>
                <strong>Open inside MetaMask</strong>
                <small>Or use VaultStake in MetaMask's own browser</small>
              </span>
            </a>
          </>
        ) : (
          <a className="wallet-option" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
            <MetaMaskMark />
            <span>
              <strong>Install MetaMask</strong>
              <small>MetaMask isn’t in this browser yet. Install it, then reload this page.</small>
            </span>
          </a>
        )}
        <button className="wallet-option" onClick={() => w.connect('injected')} disabled={!w.hasInjected || w.status === 'connecting'}>
          <span className="wallet-generic" aria-hidden="true">◇</span>
          <span>
            <strong>Other browser wallet</strong>
            <small>{w.hasInjected ? 'Use the wallet installed in this browser' : 'No browser wallet found'}</small>
          </span>
        </button>
        {w.error && <p className="form-error" role="alert">{w.error}</p>}
        <p className="fine">By connecting you agree that VaultStake vaults are experimental software and rates can change.</p>
      </div>
    </dialog>
  )
}

function MetaMaskMark() {
  // Simple fox-like geometric mark, drawn for this UI (not the MetaMask logo file).
  return (
    <svg className="wallet-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 5l10 7-2-5zM28 5l-10 7 2-5z" fill="#e2761b" />
      <path d="M6 19l3 8 7-2 7 2 3-8-4-6H10z" fill="#f6851b" />
      <path d="M12 20l2 1-2 1zM20 20l-2 1 2 1z" fill="#233447" />
    </svg>
  )
}
