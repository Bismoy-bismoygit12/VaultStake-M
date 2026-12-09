import { useMemo, useState } from 'react'
import { PageIntro, RiskBar } from '../components/AppLayout'
import { Coin } from '../components/Art'
import { SupplyDialog } from '../components/SupplyDialog'
import { fmtDate, usePublicVaults, useVaultState } from '../vaults'
import { TokenGlyph } from '../components/TokenGlyph'
import { Reveal } from '../motion'
import { compactUsd, type Opportunity, type Risk } from '../data'
import { fill, toNumber, useProtocol, useSection } from '../cms/content'

const risks: Risk[] = ['Core', 'Medium', 'Advanced']

export function AppEarnPage() {
  const p = useProtocol()
  const intro = useSection('earn', 'intro')
  const sav = useSection('earn', 'savings')
  const fix = useSection('earn', 'fixed')
  const table = useSection('earn', 'opportunities')
  const opportunities: Opportunity[] = useMemo(
    () => (table.rows ?? []).map((r: Omit<Opportunity, 'id'>, i: number) => ({ ...r, id: String(i), name: fill(r.name, p), action: fill(r.action, p) })),
    [table.rows, p],
  )
  const asRisk = (r: unknown): Risk => (risks.includes(r as Risk) ? r as Risk : 'Core')
  const [risk, setRisk] = useState<Risk | null>(null)
  const [net, setNet] = useState('All networks')
  const [open, setOpen] = useState<Opportunity | null>(null)
  const vaults = usePublicVaults().data ?? []
  const savVault = vaults.find(v => v.kind === 'savings' && v.assetSymbol.toUpperCase() === 'MUSD') ?? null
  const fixVault = vaults.find(v => v.kind === 'fixed' && v.assetSymbol.toUpperCase() === 'MUSD') ?? null
  const savLive = useVaultState(savVault).data
  const fixLive = useVaultState(fixVault).data
  const savRate = savLive ? savLive.rateBps / 100 : toNumber(sav.rate, p)
  const fixRate = fixLive ? fixLive.rateBps / 100 : toNumber(fix.rate, p)
  const nets = ['All networks', ...new Set(opportunities.map(o => o.network))]
  const rows = useMemo(
    () => opportunities.filter(o => (!risk || o.risk === risk) && (net === 'All networks' || o.network === net)),
    [risk, net, opportunities],
  )
  return (
    <div className="a-wrap">
      {intro.visible && <PageIntro chips={(intro.chips ?? []).map((c: { text: string }) => fill(c.text, p))} title={fill(intro.title, p)} text={fill(intro.text, p)} />}
      {(sav.visible || fix.visible) && <div className="feature-pair">
        {sav.visible && <Reveal className="f-card glass">
          <div className="f-top"><Coin glyph="dollar" tone="b" className="f-coin" />{sav.badge && <span className="pill-sm">{fill(sav.badge, p)}</span>}</div>
          <h2>{fill(sav.title, p)}</h2>
          <p>{fill(sav.text, p)}</p>
          <div className="f-foot">
            <div><small>Rate</small><b>{savRate.toFixed(2)}%</b></div>
            <div><small>Risk</small><RiskBar level={asRisk(sav.risk)} /></div>
            <button className="btn-app" onClick={() => setOpen({ id: 'sav', name: fill(sav.title, p), action: 'Supply mUSD', symbol: 'smUSD', network: 'Ethereum', risk: asRisk(sav.risk), rate: savRate, rate30: null, tvl: 0 })}>{fill(sav.button, p)}</button>
          </div>
        </Reveal>}
        {fix.visible && <Reveal className="f-card glass" delay={90}>
          <div className="f-top"><Coin glyph="leaf" tone="c" className="f-coin" />{fix.badge && <span className="pill-sm">{fill(fix.badge, p)}</span>}</div>
          <h2>{fill(fix.title, p)}</h2>
          <p>{fill(fix.text, p)}</p>
          <div className="f-foot">
            <div><small>Rate</small><b>{fixRate.toFixed(2)}%</b></div>
            {(fixVault?.maturity || fix.maturity) && <div><small>Maturity date</small><b>{fixVault?.maturity ? fmtDate(fixVault.maturity) : fill(fix.maturity, p)}</b></div>}
            <div><small>Risk</small><RiskBar level={asRisk(fix.risk)} /></div>
            <button className="btn-app" onClick={() => setOpen({ id: 'fix', name: fill(fix.title, p), action: 'Supply mUSD', symbol: 'fmUSD', network: 'Ethereum', risk: asRisk(fix.risk), rate: fixRate, rate30: null, tvl: 0 })}>{fill(fix.button, p)}</button>
          </div>
        </Reveal>}
      </div>}

      {table.visible && <section className="opps">
        <h2>{fill(table.title, p)}</h2>
        <div className="opps-bar">
          <div className="risk-filter" role="group" aria-label="Risk">
            <span>Risk:</span>
            {risks.map(r => (
              <button key={r} className={`chip-btn ${risk === r ? 'on' : ''}`} aria-pressed={risk === r} onClick={() => setRisk(risk === r ? null : r)}>{r}</button>
            ))}
          </div>
          <label className="pill-select">
            <span className="sr">Network</span>
            <select value={net} onChange={e => setNet(e.target.value)}>{nets.map(n => <option key={n}>{n}</option>)}</select>
          </label>
        </div>
        <div className="t-wrap glass">
          <table className="t">
            <thead>
              <tr><th>Token</th><th className="hide-sm">Network</th><th className="hide-xs">Risk profile</th><th className="r">Rate</th><th className="r hide-sm">30D rate</th><th className="r">TVL</th><th className="r hide-sm">My position</th></tr>
            </thead>
            <tbody>
              {rows.map(o => (
                <tr key={o.id} tabIndex={0} onClick={() => setOpen(o)} onKeyDown={e => e.key === 'Enter' && setOpen(o)}>
                  <td><span className="tok"><TokenGlyph symbol={o.symbol} logo={o.logo} /><span><b>{o.name}</b><small>{o.action}</small></span></span></td>
                  <td className="hide-sm"><span className="net-dot" title={o.network}>{o.network[0]}</span></td>
                  <td className="hide-xs"><RiskBar level={asRisk(o.risk)} /></td>
                  <td className="r num">{o.rate == null ? '–' : o.rate.toFixed(2) + '%'}</td>
                  <td className="r num hide-sm">{o.rate30 == null ? '–' : o.rate30.toFixed(2) + '%'}</td>
                  <td className="r num">{compactUsd(o.tvl)}</td>
                  <td className="r hide-sm muted">–</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="t-empty">Nothing matches these filters. Clear the risk filter to see every opportunity.</p>}
        </div>
      </section>}
      <SupplyDialog opp={open} onClose={() => setOpen(null)} />
    </div>
  )
}
