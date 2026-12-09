import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAccount, useConnect, useDisconnect } from 'wagmi'
import { ApiError } from '../api'
import { TokenGlyph } from '../components/TokenGlyph'
import { fmtAmount } from '../balances'
import { shortAddr } from '../wallet'
import { chains, testnetIds } from '../wagmi'
import { useSection } from '../cms/content'
import {
  NATIVE, addrLink, chainName, deployEthVault, deployFixedVault, deployTestUsd, deployVault, fmtDate, readToken, setDepositsOpen, setRate, topUp, txError,
  useAdminVaults, useDeleteVault, useRegisterVault, useUpdateVault, useVaultState, type Vault,
} from '../vaults'

/** Admin wallet bar: the vault owner is whichever wallet signs the deploy. */
function AdminWallet() {
  const acc = useAccount()
  const { connectors, connect, isPending, error } = useConnect()
  const { disconnect } = useDisconnect()
  if (acc.address) return (
    <div className="vault-wallet glass">
      <span><b>{shortAddr(acc.address)}</b> <small className="muted">on {acc.chain?.name ?? `chain ${acc.chainId}`}</small></span>
      <button className="btn btn-ghost btn-sm" onClick={() => disconnect()}>Disconnect</button>
    </div>
  )
  return (
    <div className="vault-wallet glass">
      <span className="muted">Connect the wallet that will own the vaults. It signs every deploy and pays the gas.</span>
      <button className="btn btn-primary btn-sm" disabled={isPending} onClick={() => connectors[0] && connect({ connector: connectors[0] })}>{isPending ? 'Check MetaMask…' : 'Connect wallet'}</button>
      {error && <small className="form-error">{txError(error)}</small>}
    </div>
  )
}

export function AdminVaultsPage() {
  const nav = useNavigate()
  const list = useAdminVaults()
  const acc = useAccount()
  const [flash, setFlash] = useState('')
  useEffect(() => { if (list.error instanceof ApiError && list.error.status === 401) nav({ to: '/admin' }) }, [list.error, nav])
  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(''), 4000) }
  const vaults = list.data ?? []

  return (
    <>
      <header className="admin-head">
        <div>
          <h1>Vaults</h1>
          <p className="muted">
            Savings vaults people supply into from Earn. Each one is a contract you deploy from your own wallet, so you own it.
            Deposits earn the rate you set, paid from an interest reserve you top up. Start on a testnet like Sepolia.
          </p>
        </div>
      </header>
      {flash && <div className="toast" role="status">{flash}</div>}
      <AdminWallet />

      <div className="table-wrap vault-list">
        <table className="data admin-table">
          <thead><tr><th scope="col">Vault</th><th scope="col" className="hide-sm">Network</th><th scope="col" className="r">Rate</th><th scope="col" className="r hide-xs">Owed to savers</th><th scope="col" className="r hide-xs">Free reserve</th><th scope="col">On site</th><th scope="col"><span className="sr">Manage</span></th></tr></thead>
          <tbody>
            {vaults.map(v => <VaultRow key={v.id} v={v} me={acc.address} onSaid={say} />)}
            {!list.isPending && !vaults.length && <tr><td colSpan={7} className="empty-row">No vaults yet. Deploy the first one below.</td></tr>}
          </tbody>
        </table>
      </div>

      <SetupEarn vaults={vaults} onDone={say} />
      <DeployVault onDone={say} />
    </>
  )
}

function VaultRow({ v, me, onSaid }: { v: Vault; me?: string; onSaid: (m: string) => void }) {
  const st = useVaultState(v)
  const upd = useUpdateVault()
  const del = useDeleteVault()
  const [open, setOpen] = useState(false)
  const [rate, setRateInput] = useState('')
  const [amt, setAmt] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const isOwner = !!me && st.data?.owner.toLowerCase() === me.toLowerCase()
  const run = (label: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(label); setErr('')
    fn().then(() => { onSaid(done); st.refetch() }, e => setErr(txError(e))).finally(() => setBusy(''))
  }
  const link = addrLink(v.chainId, v.address)
  return (
    <>
      <tr className={v.enabled ? '' : 'is-off'}>
        <td><span className="asset-cell"><TokenGlyph symbol={v.assetSymbol} /><span><strong>{v.name}</strong><small>{v.kind === 'fixed' ? `Fixed until ${v.maturity ? fmtDate(v.maturity) : '?'}` : `Savings, ${v.assetSymbol} → ${v.shareSymbol}`} · {link ? <a href={link} target="_blank" rel="noreferrer noopener">{shortAddr(v.address)}</a> : shortAddr(v.address)}</small></span></span></td>
        <td className="hide-sm">{chainName(v.chainId)}</td>
        <td className="r num">{st.data ? `${(st.data.rateBps / 100).toFixed(2)}%` : st.isError ? '?' : '…'}</td>
        <td className="r num hide-xs">{st.data ? fmtAmount(st.data.totalAssets) : '…'}{st.data && !st.data.depositsOpen && <small className="muted"> closed</small>}</td>
        <td className="r num hide-xs">{st.data ? fmtAmount(st.data.reserve) : '…'}</td>
        <td><button className={`toggle ${v.enabled ? 'on' : ''}`} role="switch" aria-checked={v.enabled} aria-label={`Show ${v.name} on site`} onClick={() => upd.mutate({ id: v.id, enabled: !v.enabled })}><span /></button></td>
        <td className="r"><button className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Close' : 'Manage'}</button></td>
      </tr>
      {open && (
        <tr className="vault-manage"><td colSpan={7}>
          {!isOwner && <p className="muted small-note">{me ? 'This wallet is not the vault owner, so only the site settings below apply.' : 'Connect the owner wallet to change the rate or top up the reserve.'} Owner: {st.data ? shortAddr(st.data.owner) : '…'}</p>}
          <div className="vault-actions">
            <label className="field"><span>New rate, % a year</span><input type="number" step="0.01" min={0} max={50} value={rate} onChange={e => setRateInput(e.target.value)} placeholder={st.data ? (st.data.rateBps / 100).toFixed(2) : ''} /></label>
            <button className="btn btn-ghost" disabled={!isOwner || !rate || !!busy} onClick={() => run('rate', () => setRate(v, +rate), `Rate set to ${(+rate).toFixed(2)}%`)}>{busy === 'rate' ? 'Confirm in wallet…' : 'Set rate'}</button>
            <label className="field"><span>Add to interest reserve, {v.assetSymbol}</span><input type="number" step="any" min={0} value={amt} onChange={e => setAmt(e.target.value)} placeholder="1000" /></label>
            <button className="btn btn-ghost" disabled={!isOwner || !+amt || !!busy} onClick={() => run('top', () => topUp(v, amt), `Added ${amt} ${v.assetSymbol} to the reserve`)}>{busy === 'top' ? 'Confirm in wallet…' : v.faucet ? 'Mint into reserve' : 'Send to reserve'}</button>
            {st.data && <button className="btn btn-ghost" disabled={!isOwner || !!busy} onClick={() => run('open', () => setDepositsOpen(v, !st.data!.depositsOpen), st.data!.depositsOpen ? 'New deposits closed' : 'Deposits open')}>{busy === 'open' ? 'Confirm in wallet…' : st.data.depositsOpen ? 'Close new deposits' : 'Open deposits'}</button>}
            <span className="grow" />
            <button className="btn btn-ghost danger-text" disabled={del.isPending} onClick={() => { if (confirm(`Remove ${v.name} from the site? The contract and everyone's deposits stay on chain.`)) del.mutate(v.id, { onSuccess: () => onSaid(`${v.name} removed from the site`) }) }}>Remove from site</button>
          </div>
          {err && <p className="form-error" role="alert">{err}</p>}
          <p className="muted small-note">{v.kind === 'fixed'
            ? "Each deposit's interest is set aside from the free reserve when it's made, so a deposit is refused if the reserve can't cover it. Keep the reserve topped up. A new rate applies only to new deposits."
            : 'Interest is paid from the reserve. When it runs out, growth pauses, but everyone can still withdraw what they put in plus what they earned.'}</p>
        </td></tr>
      )}
    </>
  )
}

function DeployVault({ onDone }: { onDone: (m: string) => void }) {
  const acc = useAccount()
  const register = useRegisterVault()
  const [chainId, setChainId] = useState(11155111)
  const [asset, setAsset] = useState('')
  const [isTest, setIsTest] = useState(false)
  const [kind, setKind] = useState<'savings' | 'fixed'>('savings')
  const [name, setName] = useState('Moss Savings')
  const [symbol, setSymbol] = useState('smUSD')
  const [rate, setRateInput] = useState('4.25')
  const [maturity, setMaturity] = useState(() => new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10))
  const pickKind = (k: 'savings' | 'fixed') => {
    setKind(k)
    if (k === 'fixed') { setName(n => n === 'Moss Savings' ? 'Fixed Yield' : n); setRateInput(r => r === '4.25' ? '5.10' : r) }
    else { setName(n => n === 'Fixed Yield' ? 'Moss Savings' : n); setRateInput(r => r === '5.10' ? '4.25' : r) }
  }
  const maturityOk = kind === 'savings' || new Date(maturity).getTime() > Date.now() + 3600_000
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const validAsset = /^0x[a-fA-F0-9]{40}$/.test(asset)

  const makeToken = () => {
    setBusy('token'); setErr('')
    deployTestUsd(chainId).then(a => { setAsset(a); setIsTest(true) }, e => setErr(txError(e))).finally(() => setBusy(''))
  }
  const make = async () => {
    setBusy('vault'); setErr('')
    try {
      const token = await readToken(chainId, asset as `0x${string}`)
      // Fixed vaults mature at the end of the chosen day, UTC.
      const end = new Date(`${maturity}T23:59:59Z`)
      const address = kind === 'fixed'
        ? await deployFixedVault(chainId, asset as `0x${string}`, name, +rate, end)
        : await deployVault(chainId, asset as `0x${string}`, name, symbol, +rate)
      setBusy('save')
      await register.mutateAsync({ name, chainId, address, assetAddress: asset as `0x${string}`, assetSymbol: token.symbol, assetDecimals: token.decimals, shareSymbol: kind === 'fixed' ? 'fixed' : symbol, faucet: isTest, enabled: true, kind, maturity: kind === 'fixed' ? end.toISOString() : null })
      onDone(`${name} is live on ${chainName(chainId)}. Add an interest reserve from Manage.`)
      setAsset(''); setIsTest(false)
    } catch (e) { setErr(e instanceof ApiError ? e.message : txError(e)) } finally { setBusy('') }
  }

  return (
    <section className="vault-deploy glass">
      <h2>Deploy a vault</h2>
      <p className="muted">Your wallet signs two things at most: a test token if you need one, then the vault. Both cost a little gas on the chosen network.</p>
      <fieldset className="kind-pick">
        <legend>Type</legend>
        <label className={kind === 'savings' ? 'on' : ''}><input type="radio" name="vkind" checked={kind === 'savings'} onChange={() => pickKind('savings')} /><strong>Savings</strong><small>Variable rate, withdraw any time. For the Moss Savings card and Earn table.</small></label>
        <label className={kind === 'fixed' ? 'on' : ''}><input type="radio" name="vkind" checked={kind === 'fixed'} onChange={() => pickKind('fixed')} /><strong>Fixed yield</strong><small>Rate locked at supply, paid at the maturity date. For the Fixed Yield card.</small></label>
      </fieldset>
      <div className="form-grid">
        <label className="field"><span>Network</span>
          <select value={chainId} onChange={e => setChainId(+e.target.value)}>{chains.map(c => <option key={c.id} value={c.id}>{c.name}{c.testnet ? ' (testnet)' : ''}</option>)}</select>
        </label>
        <label className="field"><span>Token people deposit (contract address)</span>
          <input className="mono" value={asset} onChange={e => { setAsset(e.target.value.trim()); setIsTest(false) }} placeholder="0x…" />
        </label>
        <div className="field span-2 vault-test-token">
          <span>No token on this network yet?</span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!acc.address || !!busy} onClick={makeToken}>{busy === 'token' ? 'Confirm in wallet…' : 'Deploy test mUSD with a faucet'}</button>
          <small className="muted">Free test dollars for trying the vault. Anyone can take 1,000 an hour. They have no value.</small>
        </div>
        <label className="field"><span>Vault name</span><input maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>
        {kind === 'savings'
          ? <label className="field"><span>Receipt token symbol</span><input maxLength={12} value={symbol} onChange={e => setSymbol(e.target.value)} /></label>
          : <label className="field"><span>Maturity date</span><input type="date" value={maturity} min={new Date(Date.now() + 86400_000).toISOString().slice(0, 10)} onChange={e => setMaturity(e.target.value)} /></label>}
        <label className="field"><span>Rate, % a year</span><input type="number" step="0.01" min={0} max={50} value={rate} onChange={e => setRateInput(e.target.value)} /></label>
      </div>
      {err && <p className="form-error" role="alert">{err}</p>}
      <button className="btn btn-primary" disabled={!acc.address || !validAsset || !name || (kind === 'savings' && !symbol) || !maturityOk || rate === '' || +rate > 50 || !!busy} onClick={make}>
        {busy === 'vault' ? 'Confirm in wallet…' : busy === 'save' ? 'Saving…' : !acc.address ? 'Connect a wallet to deploy' : kind === 'fixed' ? 'Deploy fixed vault' : 'Deploy vault'}
      </button>
    </section>
  )
}

type EarnRowDef = { name: string; action: string; symbol: string; rate?: number | null }

/**
 * One button that makes every coin in the Earn table usable on a testnet: for each token without a vault it deploys
 * a valueless test token with a faucet and a savings vault, then funds the interest reserve. The network's own coin
 * (ETH on Sepolia) gets an ETH vault instead, funded with a little real testnet ETH. Every step is signed in your wallet.
 */
function SetupEarn({ vaults, onDone }: { vaults: Vault[]; onDone: (m: string) => void }) {
  const acc = useAccount()
  const register = useRegisterVault()
  const table = useSection<{ rows: EarnRowDef[] }>('earn', 'opportunities')
  const testnets = chains.filter(c => testnetIds.has(c.id))
  const [chainId, setChainId] = useState(11155111)
  const [ethReserve, setEthReserve] = useState('0.02')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const chain = chains.find(c => c.id === chainId)
  const nativeSym = chain?.nativeCurrency.symbol.toUpperCase() ?? 'ETH'
  // One entry per token the table supplies, with the first row's name and rate.
  const coins = [...new Map((table.rows ?? []).map(r => {
    const sym = (r.action.split(' ')[1] || r.symbol || '').trim()
    return [sym.toUpperCase(), { sym, name: r.name, rate: r.rate ?? 4 }] as const
  }).filter(([k]) => k && k !== 'MUSD')).values()]
  const has = (sym: string) => vaults.some(v => v.chainId === chainId && v.kind !== 'fixed' && v.assetSymbol.toUpperCase() === sym.toUpperCase())
  const todo = coins.filter(c => !has(c.sym))

  const run = async () => {
    setErr('')
    for (const c of todo) {
      const isNative = c.sym.toUpperCase() === nativeSym
      const rate = Math.min(Math.max(c.rate, 0), 50)
      try {
        if (isNative) {
          setBusy(`${c.sym}: deploy the vault (1 of 2)…`)
          const address = await deployEthVault(chainId, c.name, `sm${c.sym}`, rate)
          const v = await register.mutateAsync({ name: c.name, chainId, address, assetAddress: NATIVE, assetSymbol: nativeSym, assetDecimals: 18, shareSymbol: `sm${c.sym}`, faucet: false, enabled: true, kind: 'native', maturity: null })
          if (+ethReserve > 0) { setBusy(`${c.sym}: send ${ethReserve} ${nativeSym} to the interest reserve (2 of 2)…`); await topUp(v, ethReserve) }
        } else {
          setBusy(`${c.sym}: deploy test ${c.sym} with a faucet (1 of 3)…`)
          const token = await deployTestUsd(chainId, `${c.sym} (test)`, c.sym)
          setBusy(`${c.sym}: deploy the vault (2 of 3)…`)
          const address = await deployVault(chainId, token, c.name, `sm${c.sym}`, rate)
          const v = await register.mutateAsync({ name: c.name, chainId, address, assetAddress: token, assetSymbol: c.sym, assetDecimals: 18, shareSymbol: `sm${c.sym}`, faucet: true, enabled: true, kind: 'savings', maturity: null })
          setBusy(`${c.sym}: fund the interest reserve with 10,000 test ${c.sym} (3 of 3)…`)
          await topUp(v, '10000')
        }
      } catch (e) {
        setErr(`${c.sym} stopped: ${txError(e)} Press the button again to carry on from here.`)
        setBusy(null)
        return
      }
    }
    setBusy(null)
    onDone('Every Earn coin now has a live vault.')
  }

  return (
    <section className="vault-setup glass">
      <h2>Make every Earn coin live</h2>
      <p className="muted">
        Gives each coin in the Earn table its own vault on a testnet, so Supply and Withdraw work for all of them.
        Tokens get a free test version with a faucet (1,000 an hour, no value) and a reserve of 10,000 to pay interest.
        {' '}{nativeSym} uses real testnet {nativeSym}, with a small reserve from your wallet. Your wallet signs every step.
      </p>
      <div className="form-grid">
        <label className="field"><span>Network</span>
          <select value={chainId} onChange={e => setChainId(+e.target.value)} disabled={!!busy}>
            {testnets.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="field"><span>{nativeSym} for the interest reserve</span><input inputMode="decimal" value={ethReserve} onChange={e => setEthReserve(e.target.value)} disabled={!!busy} /></label>
      </div>
      <ul className="setup-list">
        {coins.map(c => (
          <li key={c.sym}>
            <TokenGlyph symbol={c.sym} />
            <span><b>{c.sym}</b> <small className="muted">{c.name} · {c.rate}%</small></span>
            {has(c.sym) ? <span className="badge ok">Live</span> : <span className="badge">{c.sym.toUpperCase() === nativeSym ? '2 steps' : '3 steps'}</span>}
          </li>
        ))}
      </ul>
      {err && <p className="form-error" role="alert">{err}</p>}
      <button className="btn btn-primary" disabled={!acc.address || !todo.length || !!busy} onClick={run}>
        {busy ?? (!acc.address ? 'Connect your wallet above first' : todo.length ? `Set up ${todo.length} coin${todo.length === 1 ? '' : 's'} on ${chain?.name}` : 'All coins are live')}
      </button>
      {!!todo.length && !busy && <p className="muted small-note">About {todo.reduce((n, c) => n + (c.sym.toUpperCase() === nativeSym ? 2 : 3), 0)} wallet confirmations in a row. You can stop and resume any time.</p>}
    </section>
  )
}
