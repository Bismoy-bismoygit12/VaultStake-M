import { useWallet, shortAddr } from '../wallet'

export function ConnectButton({ big = false }: { big?: boolean }) {
  const w = useWallet()
  if (w.status === 'connected' && w.address) {
    return (
      <button className={`btn btn-ghost ${big ? 'btn-lg' : ''}`} onClick={w.disconnect} title="Disconnect">
        <span className="dot-live" /> {shortAddr(w.address)}
      </button>
    )
  }
  return (
    <button className={`btn btn-primary ${big ? 'btn-lg' : ''}`} onClick={w.openModal}>
      Connect wallet
    </button>
  )
}
