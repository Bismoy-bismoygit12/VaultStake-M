import { Coin, ProductIcon } from '../components/Art'
import { RiskBar } from '../components/AppLayout'
import { TokenGlyph } from '../components/TokenGlyph'
import { Reveal } from '../motion'
import { usd } from '../data'
import { CmsLink, fill, useProtocol, useSection } from '../cms/content'
import { useEffect, useRef, useState } from 'react'
import { addNetworkToWallet, useWallet, shortAddr } from '../wallet'
import { customNetworks, type CustomNetwork } from '../wagmi'
import { addTokenToWallet, chainName, fixedWithdraw, fmtDate, txError, txLink, useFixedPositions, usePosition, useVaultTokenBalances, usePublicVaults, useVaultState, withdraw, type Vault } from '../vaults'
import { usePublicAssets } from '../api'
import { fmtAmount, useHoldings, useWalletCoins } from '../balances'

type CardDef = { icon: string; name: string; badge: string; text: string; risk: string; cta: string; href: string }
const ICONS = ['dollar', 'stack', 'vault', 'bolt', 'sprout', 'moss', 'swap'] as const
const icon = (k: string) => ((ICONS as readonly string[]).includes(k) ? k : 'dollar') as (typeof ICONS)[number]
const risk = (r: string) => (['Core', 'Medium', 'Advanced'].includes(r) ? r : 'Core') as 'Core' | 'Medium' | 'Advanced'

export function AppPortfolioPage() {
  const w = useWallet()
  const assets = usePublicAssets()
  const { holdings, loading } = useHoldings(w.address, assets.data ?? [])
  const vaults = usePublicVaults()
  const wallet = useWalletCoins(w.address, w.chainId, assets.data ?? [])
  const vaultTokens = (useVaultTokenBalances(w.address, vaults.data ?? []).data ?? []).filter(t => t.amount > 0)
  // Native coins come from the wallet scan, listed tokens from their contracts, so nothing counts twice.
  const heldTokens = holdings.filter(h => h.asset.kind === 'token' && (h.amount ?? 0) > 0)
  const found = wallet.coins.filter(c => c.amount > 0).length + heldTokens.length + vaultTokens.length
  const grand = wallet.coins.reduce((s, c) => s + (c.usd ?? 0), 0) + heldTokens.reduce((s, h) => s + (h.usd ?? 0), 0)
  const busy = (loading || wallet.loading) && !found
  const hasTestnet = wallet.coins.some(c => c.testnet && c.amount > 0) || vaultTokens.some(t => t.testnet)
  const p = useProtocol()
  const connect = useSection('portfolio', 'connect')
  const assetSec = useSection('portfolio', 'assets')
  const cardSec = useSection('portfolio', 'cards')
  const statSec = useSection('portfolio', 'stats')
  const cards: CardDef[] = cardSec.items ?? []
  const stats: { label: string; value: string }[] = statSec.items ?? []
  return (
    <div className="a-wrap">
      {w.status === 'connected' && w.address ? (
        <Reveal className="banner glass">
          <div className="banner-copy">
            <small className="muted">{shortAddr(w.address)}{w.chainName ? ` on ${w.chainName}` : ''}</small>
            <h1>{busy ? 'Reading balances…' : usd(grand)}</h1>
            <p className="muted">{found
              ? `${found} balance${found === 1 ? '' : 's'} found in this wallet.${hasTestnet ? ' Testnet coins have no dollar value.' : ''}`
              : busy ? 'Checking every network…' : 'This wallet holds nothing yet on the networks VaultStake reads.'}</p>
          </div>
          <div className="pos-list">
            {wallet.coins.filter(c => c.amount > 0).slice(0, 3).map(c => (
              <div className="pos" key={c.chainId}><TokenGlyph symbol={c.symbol} /><span><b>{fmtAmount(c.amount)} {c.symbol}</b><small>{c.chain}{c.testnet ? ' (testnet)' : c.usd != null ? ` · ${usd(c.usd)}` : ''}</small></span></div>
            ))}
            {vaultTokens.slice(0, 2).map(t => (
              <div className="pos" key={t.key}><TokenGlyph symbol={t.symbol} /><span><b>{fmtAmount(t.amount)} {t.symbol}</b><small>{t.chain}{t.testnet ? ' (test token)' : ''}</small></span></div>
            ))}
            {heldTokens.slice(0, 2).map(h => (
              <div className="pos" key={h.asset.id}><TokenGlyph symbol={h.asset.symbol} logo={h.asset.logo} /><span><b>{h.asset.symbol}</b><small>{fmtAmount(h.amount)} · {usd(h.usd ?? 0)}</small></span></div>
            ))}
          </div>
        </Reveal>
      ) : connect.visible && (
        <Reveal className="banner glass">
          <div className="banner-art" aria-hidden="true"><Coin glyph="moss" tone="a" className="float f1" /><Coin glyph="dollar" tone="b" className="float f2" /></div>
          <div className="banner-copy">
            <h1><span className="accent-text">{fill(connect.highlight, p)}</span> {fill(connect.title, p)}</h1>
            <p className="muted">{fill(connect.text, p)}</p>
          </div>
          <button className="btn-app" onClick={w.openModal}>{fill(connect.button, p)}</button>
        </Reveal>
      )}

      {w.address && <>
      <h2 className="a-h2">In your wallet</h2>
      <div className="table-wrap glass">
        <table className="data">
          <thead><tr><th scope="col">Coin</th><th scope="col">Network</th><th scope="col" className="r">Balance</th><th scope="col" className="r hide-xs">Value</th></tr></thead>
          <tbody>
            {wallet.coins.map(c => (
              <tr key={c.chainId}>
                <td><span className="asset-cell"><TokenGlyph symbol={c.symbol} /><span><strong>{c.symbol}</strong><small>{c.testnet ? 'Testnet coin' : 'Native coin'}</small></span></span></td>
                <td>{c.chain}{c.current && <span className="badge net-now">Connected</span>}</td>
                <td className="r num">{fmtAmount(c.amount)}</td>
                <td className="r num hide-xs">{c.testnet ? 'No value' : c.usd == null ? '–' : usd(c.usd)}</td>
              </tr>
            ))}
            {vaultTokens.map(t => (
              <tr key={t.key}>
                <td><span className="asset-cell"><TokenGlyph symbol={t.symbol} /><span><strong>{t.symbol}</strong><small>{t.testnet ? 'Test token' : 'Token'}</small></span></span></td>
                <td>{t.chain}</td>
                <td className="r num">{fmtAmount(t.amount)}</td>
                <td className="r num hide-xs">{t.testnet ? 'No value' : '–'}</td>
              </tr>
            ))}
            {!wallet.coins.length && !vaultTokens.length && <tr><td colSpan={4} className="empty-row">{wallet.loading ? 'Checking every network…' : 'No coins found on the networks VaultStake reads.'}</td></tr>}
          </tbody>
        </table>
      </div>
      </>}

      {w.address && (vaults.data?.length ?? 0) > 0 && <>
      <h2 className="a-h2">Your savings</h2>
      <AddTokens vaults={vaults.data!} />
      <div className="net-grid">
        {vaults.data!.map(v => v.kind === 'fixed' ? <FixedCard key={v.id} v={v} me={w.address!} /> : <PositionCard key={v.id} v={v} me={w.address!} />)}
      </div>
      </>}

      {customNetworks.length > 0 && <>
      <h2 className="a-h2">More networks</h2>
      <div className="net-grid">
        {customNetworks.map(n => <NetworkCard key={n.id} n={n} current={w.chainId === n.chainId} />)}
      </div>
      </>}

      {assetSec.visible && <>
      <h2 className="a-h2">{fill(assetSec.title, p)}</h2>
      <div className="table-wrap glass">
        <table className="data">
          <thead><tr><th scope="col">Asset</th><th scope="col" className="hide-sm">Network</th><th scope="col" className="r hide-xs">Price</th><th scope="col" className="r">Rate</th><th scope="col" className="r">Your balance</th></tr></thead>
          <tbody>
            {holdings.map(h => (
              <tr key={h.asset.id}>
                <td><span className="asset-cell"><TokenGlyph symbol={h.asset.symbol} logo={h.asset.logo} /><span><strong>{h.asset.symbol}</strong><small>{h.asset.name}</small></span></span></td>
                <td className="hide-sm">{h.asset.network}</td>
                <td className="r num hide-xs">{usd(h.asset.price)}</td>
                <td className="r num">{h.asset.apy.toFixed(2)}%</td>
                <td className="r num">{w.address ? fmtAmount(h.amount) : '–'}</td>
              </tr>
            ))}
            {assets.isPending && <tr><td colSpan={5} className="empty-row">Loading assets…</td></tr>}
            {assets.isError && <tr><td colSpan={5} className="empty-row">{assets.error.message}</td></tr>}
            {assets.isSuccess && !holdings.length && <tr><td colSpan={5} className="empty-row">No coins or tokens are listed yet.</td></tr>}
          </tbody>
        </table>
      </div>
      </>}

      {cardSec.visible && <>
      <h2 className="a-h2">{fill(cardSec.title, p)}</h2>
      <div className="earn-cards">
        {cards.map((c, i) => (
          <Reveal key={i} className="e-card glass" delay={i * 80}>
            <ProductIcon kind={icon(c.icon)} />
            <h3>{fill(c.name, p)} {c.badge && <span className="badge">{fill(c.badge, p)}</span>}</h3>
            <p>{fill(c.text, p)}</p>
            <div className="e-meta"><div><small>Risk</small><RiskBar level={risk(c.risk)} /></div></div>
            <CmsLink href={c.href} className="btn-app btn-block">{fill(c.cta, p)}</CmsLink>
          </Reveal>
        ))}
      </div>
      </>}

      {statSec.visible && <>
      <h2 className="a-h2">{fill(statSec.title, p)}</h2>
      <div className="stat-grid">
        {stats.map((st, i) => (
          <Reveal key={i} className="s-tile glass" delay={i * 50}><small>{fill(st.label, p)}</small><b>{fill(st.value, p)}</b></Reveal>
        ))}
      </div>
      </>}
    </div>
  )
}

function NetworkCard({ n, current }: { n: CustomNetwork; current: boolean }) {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="net-card glass">
      <span className="asset-cell"><TokenGlyph symbol={n.symbol} logo={n.logo} /><span><strong>{n.name}</strong><small>{n.symbol} · chain {n.chainId}{n.testnet ? ' · testnet' : ''}</small></span></span>
      {current
        ? <span className="badge net-now">Connected</span>
        : <button className="btn-app net-add" disabled={busy} onClick={() => { setBusy(true); setMsg(''); addNetworkToWallet(n).then(() => setMsg('Added. MetaMask is now on ' + n.name + '.'), (e: Error) => setMsg(e.message)).finally(() => setBusy(false)) }}>
            {busy ? 'Check MetaMask…' : 'Add to MetaMask'}
          </button>}
      {msg && <small className="muted net-msg" role="status">{msg}</small>}
      {n.explorerUrl && <a className="net-link" href={n.explorerUrl} target="_blank" rel="noreferrer noopener">Open explorer</a>}
    </div>
  )
}

function PositionCard({ v, me }: { v: Vault; me: `0x${string}` }) {
  const pos = usePosition(v, me)
  const st = useVaultState(v)
  const [amt, setAmt] = useState('')
  const [step, setStep] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const worth = pos.data?.worth ?? 0
  const n = parseFloat(amt) || 0
  const go = (all: boolean) => {
    setErr(''); setDone(null)
    withdraw(v, amt, all, setStep).then(h => { setDone(h); setAmt(''); pos.refetch(); st.refetch() }, e => setErr(txError(e))).finally(() => setStep(''))
  }
  return (
    <div className="net-card glass pos-card">
      <span className="asset-cell"><TokenGlyph symbol={v.assetSymbol} /><span><strong>{v.name}</strong><small>{chainName(v.chainId)}{st.data ? ` · ${(st.data.rateBps / 100).toFixed(2)}% a year` : ''}</small></span></span>
      <b className="pos-worth num">{pos.isPending ? '…' : `${fmtAmount(worth)} ${v.assetSymbol}`}</b>
      {worth > 0 ? <>
        <div className="pos-withdraw">
          <input className="pos-input" inputMode="decimal" placeholder="Amount" value={amt} onChange={e => setAmt(e.target.value.replace(/[^0-9.]/g, ''))} aria-label={`Amount of ${v.assetSymbol} to withdraw`} />
          <button className="btn btn-ghost btn-sm" disabled={!n || n > worth || !!step} onClick={() => go(false)}>Withdraw</button>
          <button className="btn btn-ghost btn-sm" disabled={!!step} onClick={() => go(true)}>Withdraw all</button>
        </div>
      </> : <small className="muted net-msg">Nothing supplied yet. Supply from Earn to start earning.</small>}
      {step && <small className="muted net-msg" role="status">{step}</small>}
      {n > worth && <small className="form-error net-msg">You have {fmtAmount(worth)} {v.assetSymbol} in this vault.</small>}
      {err && <small className="form-error net-msg" role="alert">{err}</small>}
      {done && <small className="ok-note net-msg" role="status">Withdrawn to your wallet.{txLink(v.chainId, done) && <> <a href={txLink(v.chainId, done)!} target="_blank" rel="noreferrer noopener">View transaction</a></>}</small>}
    </div>
  )
}

function FixedCard({ v, me }: { v: Vault; me: `0x${string}` }) {
  const list = useFixedPositions(v, me)
  const st = useVaultState(v)
  const [step, setStep] = useState<{ id: number; text: string } | null>(null)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const open = (list.data ?? []).filter(x => !x.closed)
  const matured = !!v.maturity && Date.now() >= new Date(v.maturity).getTime()
  const total = open.reduce((t, x) => t + x.principal + x.interest, 0)
  const go = (id: number, early: boolean) => {
    if (early && !confirm('Leaving before the maturity date gives back what you put in, without the interest. Continue?')) return
    setErr(''); setDone(null)
    fixedWithdraw(v, id, t => setStep({ id, text: t })).then(h => { setDone(h); list.refetch(); st.refetch() }, e => setErr(txError(e))).finally(() => setStep(null))
  }
  return (
    <div className="net-card glass pos-card">
      <span className="asset-cell"><TokenGlyph symbol={v.assetSymbol} /><span><strong>{v.name}</strong><small>{chainName(v.chainId)}{v.maturity ? ` · matures ${fmtDate(v.maturity)}` : ''}</small></span></span>
      <b className="pos-worth num">{list.isPending ? '…' : `${fmtAmount(total)} ${v.assetSymbol}`}</b>
      {open.length ? (
        <ul className="fx-list">
          {open.map(x => (
            <li key={x.id}>
              <span><b>{fmtAmount(x.principal)}</b> in, <b>{fmtAmount(x.principal + x.interest)}</b> {v.assetSymbol} at maturity<small className="muted"> · since {fmtDate(x.start * 1000)}</small></span>
              {matured
                ? <button className="btn btn-primary btn-sm" disabled={!!step} onClick={() => go(x.id, false)}>{step?.id === x.id ? step.text : 'Claim'}</button>
                : <button className="btn btn-ghost btn-sm" disabled={!!step} onClick={() => go(x.id, true)}>{step?.id === x.id ? step.text : 'Exit early'}</button>}
            </li>
          ))}
        </ul>
      ) : <small className="muted net-msg">Nothing locked yet. Use Fixed Yield on Earn to lock a rate.</small>}
      {err && <small className="form-error net-msg" role="alert">{err}</small>}
      {done && <small className="ok-note net-msg" role="status">Sent to your wallet.{txLink(v.chainId, done) && <> <a href={txLink(v.chainId, done)!} target="_blank" rel="noreferrer noopener">View transaction</a></>}</small>}
    </div>
  )
}

/** One button per test token the vaults use, so it shows up in MetaMask's token list. */
function AddTokens({ vaults }: { vaults: Vault[] }) {
  const tokens = [...new Map(vaults.filter(v => v.kind !== 'native').map(v => [`${v.chainId}:${v.assetAddress.toLowerCase()}`, v])).values()]
  const [msg, setMsg] = useState('')
  // /app/portfolio?addToken=mUSD opens the wallet's "add token" prompt by itself once the wallet is connected.
  const asked = useRef(false)
  useEffect(() => {
    const url = new URL(location.href)
    const want = url.searchParams.get('addToken')
    if (!want || asked.current) return
    const v = tokens.find(t => t.assetSymbol.toLowerCase() === want.toLowerCase())
    if (!v) return
    asked.current = true
    url.searchParams.delete('addToken'); history.replaceState(null, '', url)
    setMsg('Check MetaMask and press Add token.')
    addTokenToWallet(v).then(() => setMsg(`${v.assetSymbol} added to your wallet's token list.`), e => setMsg(txError(e)))
  }, [tokens])
  return (
    <p className="muted add-tokens">
      {tokens.map(v => (
        <button key={v.assetAddress + v.chainId} type="button" className="btn btn-ghost btn-sm" onClick={() => { setMsg(''); addTokenToWallet(v).then(() => setMsg(`${v.assetSymbol} added to your wallet's token list.`), e => setMsg(txError(e))) }}>
          Add {v.assetSymbol} ({chainName(v.chainId)}) to MetaMask
        </button>
      ))}
      {msg && <small role="status">{msg}</small>}
    </p>
  )
}
