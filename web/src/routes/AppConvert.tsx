import { useState } from 'react'
import { PageIntro } from '../components/AppLayout'
import { TokenGlyph } from '../components/TokenGlyph'
import { usePublicAssets } from '../api'
import { fill, useProtocol, useSection } from '../cms/content'
import { fmtAmount, useHoldings } from '../balances'
import { useWallet } from '../wallet'

export function AppConvertPage() {
  const [tab, setTab] = useState<'convert' | 'bridge'>('convert')
  const [from, setFrom] = useState('USDC')
  const [to, setTo] = useState('mUSD')
  const [amt, setAmt] = useState('')
  const w = useWallet()
  const p = useProtocol()
  const intro = useSection('convert', 'intro')
  const ui = useSection('convert', 'widget')
  const assets = usePublicAssets().data ?? []
  const listed = assets.filter(a => a.kind === 'token')
  const tokens = [...new Set([...listed.map(a => a.symbol), 'mUSD'])]
  const { holdings } = useHoldings(w.address, listed)
  const bal = (sym: string) => w.status !== 'connected' ? '–' : fmtAmount(holdings.find(h => h.asset.symbol === sym)?.amount ?? (sym === 'mUSD' ? 0 : null))
  return (
    <div className="a-wrap narrow">
      {intro.visible && <PageIntro chips={(intro.chips ?? []).map((c: { text: string }) => fill(c.text, p))} title={fill(intro.title, p)} text={fill(intro.text, p)} />}
      <div className="seg-tabs enter e4" role="tablist">
        <button role="tab" aria-selected={tab === 'convert'} className={tab === 'convert' ? 'on' : ''} onClick={() => setTab('convert')}>{fill(ui.convertTab, p)}</button>
        <button role="tab" aria-selected={tab === 'bridge'} className={tab === 'bridge' ? 'on' : ''} onClick={() => setTab('bridge')}>{fill(ui.bridgeTab, p)}</button>
      </div>
      <div className="widget glass enter e5">
        <div className="wb-net"><span>Network</span><span className="tok-pill">{fill(tab === 'convert' ? ui.network : ui.bridgeNetwork, p)}</span></div>
        <div className="widget-box">
          <div className="wb-row"><small>From</small><small>Balance: {bal(from)}</small></div>
          <div className="wb-row">
            <input className="wb-input" inputMode="decimal" placeholder="0.00" value={amt} onChange={e => setAmt(e.target.value.replace(/[^0-9.]/g, ''))} aria-label="Amount to convert" />
            <TokenSelect value={from} options={tokens} onChange={setFrom} />
          </div>
        </div>
        <button className="flip" aria-label="Swap direction" onClick={() => { setFrom(to); setTo(from) }}>
          <svg viewBox="0 0 16 16"><path d="M5 3v10M2 10l3 3 3-3M11 13V3M8 6l3-3 3 3" /></svg>
        </button>
        <div className="widget-box">
          <div className="wb-row"><small>To</small><small>Balance: {bal(to)}</small></div>
          <div className="wb-row">
            <span className="wb-input ro">{amt || '0.00'}</span>
            <TokenSelect value={to} options={tokens} onChange={setTo} />
          </div>
        </div>
      </div>
      {w.status === 'connected'
        ? <button className="btn-app btn-block big enter e6" disabled={!parseFloat(amt)}>{fill(ui.review, p)}</button>
        : <button className="btn-app btn-block big enter e6" onClick={w.openModal}>Connect wallet</button>}
    </div>
  )
}

function TokenSelect({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="tok-select">
      <TokenGlyph symbol={value} size={22} />
      <select value={value} onChange={e => onChange(e.target.value)} aria-label="Token">
        {(options.includes(value) ? options : [value, ...options]).map(o => <option key={o}>{o}</option>)}
      </select>
    </label>
  )
}
