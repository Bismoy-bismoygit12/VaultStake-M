import { useState } from 'react'
import { PageIntro } from '../components/AppLayout'
import { TokenGlyph } from '../components/TokenGlyph'
import { SpinningCoin } from '../components/Art'
import { fill, useProtocol, useSection } from '../cms/content'
import { useWallet } from '../wallet'


export function AppStakePage() {
  const [tab, setTab] = useState<'stake' | 'unstake'>('stake')
  const [amt, setAmt] = useState('')
  const [rw, setRw] = useState(0)
  const w = useWallet()
  const p = useProtocol()
  const intro = useSection('stake', 'intro')
  const rewardsSec = useSection('stake', 'rewards')
  const side = useSection('stake', 'side')
  const rewards: { label: string; note: string; apy: number | null }[] = rewardsSec.items ?? []
  return (
    <div className="a-wrap stake-grid">
      <div>
        {intro.visible && <PageIntro chips={(intro.chips ?? []).map((c: { text: string }) => fill(c.text, p))} title={fill(intro.title, p)} text={fill(intro.text, p)} />}
        <div className="seg-tabs enter e4" role="tablist">
          <button role="tab" aria-selected={tab === 'stake'} className={tab === 'stake' ? 'on' : ''} onClick={() => setTab('stake')}>Stake</button>
          <button role="tab" aria-selected={tab === 'unstake'} className={tab === 'unstake' ? 'on' : ''} onClick={() => setTab('unstake')}>Unstake</button>
        </div>
        <div className="widget glass enter e5">
          <div className="widget-box">
            <div className="wb-row"><small>{tab === 'stake' ? 'Stake' : 'Unstake'}</small><small>Balance: {w.status === 'connected' ? '48,210 MOSS' : '–'}</small></div>
            <div className="wb-row">
              <input className="wb-input" inputMode="decimal" placeholder="0.00" value={amt} onChange={e => setAmt(e.target.value.replace(/[^0-9.]/g, ''))} aria-label="Amount of MOSS" />
              <span className="tok-pill"><TokenGlyph symbol="MOSS" size={22} /> MOSS</span>
            </div>
          </div>
          {tab === 'stake' && rewardsSec.visible && rewards.length > 0 && (
            <fieldset className="reward-pick">
              <legend>{fill(rewardsSec.legend, p)}</legend>
              {rewards.map((r, i) => (
                <label key={i} className={rw === i ? 'on' : ''}>
                  <input type="radio" name="rw" checked={rw === i} onChange={() => setRw(i)} />
                  <span><b>{fill(r.label, p)}</b><small>{fill(r.note, p)}</small></span>
                  <b className="num">{r.apy == null ? '–' : Number(r.apy).toFixed(2) + '%'}</b>
                </label>
              ))}
            </fieldset>
          )}
        </div>
        {w.status === 'connected'
          ? <button className="btn-app btn-block big enter e6" disabled={!parseFloat(amt)}>Review {tab}</button>
          : <button className="btn-app btn-block big enter e6" onClick={w.openModal}>Connect wallet</button>}
      </div>
      {side.visible && (
        <aside className="stake-side glass enter e5">
          <SpinningCoin />
          <dl className="kv">
            {(side.rows ?? []).map((r: { label: string; value: string }, i: number) => <div key={i}><dt>{fill(r.label, p)}</dt><dd>{fill(r.value, p)}</dd></div>)}
          </dl>
        </aside>
      )}
    </div>
  )
}
