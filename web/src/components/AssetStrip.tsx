import { usePublicAssets } from '../api'
import { usd } from '../data'
import { TokenGlyph } from './TokenGlyph'

/** Scrolling row of the coins and tokens admins list in /admin. Polls, so changes show up within seconds. */
export function AssetStrip() {
  const { data } = usePublicAssets()
  if (!data?.length) return null
  const row = data.map(a => (
    <span className="strip-item" key={a.id}>
      <TokenGlyph symbol={a.symbol} logo={a.logo} size={26} />
      <b>{a.symbol}</b>
      <span className="num">{usd(a.price)}</span>
      <span className={`num ${a.change24h >= 0 ? 'up' : 'down'}`}>{a.change24h >= 0 ? '+' : ''}{a.change24h.toFixed(2)}%</span>
      {a.apy > 0 && <span className="strip-apy">{a.apy.toFixed(2)}% APY</span>}
    </span>
  ))
  return (
    <section className="asset-strip" aria-label="Supported coins and tokens">
      <div className="strip-track">
        <div className="strip-run">{row}</div>
        <div className="strip-run" aria-hidden="true">{row}</div>
      </div>
    </section>
  )
}
