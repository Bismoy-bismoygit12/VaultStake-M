import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ApiError, useAdminNetworks, useDeleteNetwork, useSaveNetwork, useToggleNetwork, type NetworkInput } from '../api'
import { TokenGlyph } from '../components/TokenGlyph'
import { addNetworkToWallet } from '../wallet'

type Draft = NetworkInput & { id?: string }
const empty: Draft = { name: '', chainId: 0, rpcUrl: '', symbol: '', decimals: 18, explorerUrl: '', logo: '', testnet: true, enabled: true }

export function AdminNetworksPage() {
  const nav = useNavigate()
  const list = useAdminNetworks()
  const toggle = useToggleNetwork()
  const [editing, setEditing] = useState<Draft | null>(null)
  const [flash, setFlash] = useState('')

  const err = list.error ?? toggle.error
  useEffect(() => { if (err instanceof ApiError && err.status === 401) nav({ to: '/admin' }) }, [err, nav])

  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(''), 3200) }
  const nets = list.data ?? []

  return (
    <>
      <header className="admin-head">
        <div>
          <h1>Networks</h1>
          <p className="muted">
            Add any EVM chain, like a testnet. Visitors see its coin in Portfolio and can add it to MetaMask in one click.
            Ethereum, Arbitrum, Base, Optimism, Polygon, BNB Chain and their test networks are built in.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({ ...empty })}>Add network</button>
      </header>

      {flash && <div className="toast" role="status">{flash}</div>}
      {err && !(err instanceof ApiError && err.status === 401) && <p className="form-error" role="alert">{err.message}</p>}

      <div className="table-wrap">
        <table className="data admin-table">
          <thead>
            <tr>
              <th scope="col">Network</th><th scope="col" className="r hide-xs">Chain ID</th><th scope="col" className="hide-sm">RPC URL</th>
              <th scope="col" className="hide-xxs">Type</th><th scope="col">On site</th><th scope="col"><span className="sr">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            {nets.map(n => (
              <tr key={n.id} className={n.enabled ? '' : 'is-off'}>
                <td><span className="asset-cell"><TokenGlyph symbol={n.symbol} logo={n.logo} /><span><strong>{n.name}</strong><small>{n.symbol}</small></span></span></td>
                <td className="r num hide-xs">{n.chainId}</td>
                <td className="hide-sm mono net-rpc">{n.rpcUrl.replace('https://', '')}</td>
                <td className="hide-xxs"><span className="tag">{n.testnet ? 'Testnet' : 'Mainnet'}</span></td>
                <td>
                  <button className={`toggle ${n.enabled ? 'on' : ''}`} role="switch" aria-checked={n.enabled} aria-label={`Show ${n.name} on site`}
                    onClick={() => toggle.mutate({ id: n.id, enabled: !n.enabled }, { onSuccess: () => say(`${n.name} ${n.enabled ? 'turned off' : 'turned on'}. Visitors see it after a page reload.`) })}
                  ><span /></button>
                </td>
                <td className="r"><button className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...n, explorerUrl: n.explorerUrl ?? '', logo: n.logo ?? '' })}>Edit</button></td>
              </tr>
            ))}
            {!list.isPending && nets.length === 0 && (
              <tr><td colSpan={6} className="empty-row">No custom networks yet. Use Add network to add one, like a testnet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <NetworkDrawer net={editing} onClose={() => setEditing(null)} onDone={m => { setEditing(null); say(m) }} />
    </>
  )
}

function NetworkDrawer({ net, onClose, onDone }: { net: Draft | null; onClose: () => void; onDone: (msg: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [f, setF] = useState<Draft>(empty)
  const save = useSaveNetwork()
  const del = useDeleteNetwork()
  const [confirmDel, setConfirmDel] = useState(false)
  const [walletMsg, setWalletMsg] = useState('')

  useEffect(() => {
    const d = ref.current!
    if (net) { setF({ ...net }); save.reset(); del.reset(); setConfirmDel(false); setWalletMsg(''); if (!d.open) d.showModal() }
    else if (d.open) d.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net])
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setF(x => ({ ...x, [k]: v }))
  const isNew = !net?.id
  const error = save.error ?? del.error
  const body = () => ({ ...f, name: f.name.trim(), rpcUrl: f.rpcUrl.trim(), symbol: f.symbol.trim().toUpperCase(), explorerUrl: (f.explorerUrl || '').trim() || null, logo: (f.logo || '').trim() || null })

  return (
    <dialog ref={ref} className="drawer" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); save.mutate(body(), { onSuccess: n => onDone(`${n.name} ${isNew ? 'added' : 'saved'}. Visitors see it after a page reload.`) }) }}>
        <header className="modal-head">
          <h2>{isNew ? 'Add network' : `Edit ${net?.name}`}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className="form-grid">
          <label className="field span-2"><span>Network name</span><input required maxLength={60} value={f.name} onChange={e => set('name', e.target.value)} placeholder="Veltis Testnet" /></label>
          <label className="field span-2"><span>RPC URL</span><input required type="url" pattern="https://.+" title="A full https:// link" maxLength={300} className="mono" value={f.rpcUrl} onChange={e => set('rpcUrl', e.target.value)} placeholder="https://evm.example.network" /></label>
          <label className="field"><span>Chain ID</span><input required type="number" min={1} step={1} value={f.chainId || ''} onChange={e => set('chainId', +e.target.value)} placeholder="835471" /></label>
          <label className="field"><span>Currency symbol</span><input required maxLength={10} pattern="[A-Za-z0-9.]+" value={f.symbol} onChange={e => set('symbol', e.target.value)} placeholder="VLTS" /></label>
          <label className="field"><span>Decimals</span><input required type="number" min={0} max={36} value={f.decimals} onChange={e => set('decimals', +e.target.value)} /></label>
          <label className="field"><span>Kind</span>
            <select value={f.testnet ? 'test' : 'main'} onChange={e => set('testnet', e.target.value === 'test')}><option value="test">Testnet</option><option value="main">Mainnet</option></select>
          </label>
          <label className="field span-2"><span>Block explorer link (optional)</span><input type="url" pattern="https://.+" maxLength={300} value={f.explorerUrl ?? ''} onChange={e => set('explorerUrl', e.target.value)} placeholder="https://explorer.example.network" /></label>
          <label className="field span-2"><span>Logo link (optional)</span><input type="url" pattern="https://.+" maxLength={300} value={f.logo ?? ''} onChange={e => set('logo', e.target.value)} placeholder="A full https:// image link" /></label>
        </div>

        <label className="check-row"><input type="checkbox" checked={f.enabled} onChange={e => set('enabled', e.target.checked)} /> Show on the site</label>
        <p className="muted small-note">Saving checks the RPC URL answers and serves this chain ID.</p>

        <div className="preview-row">
          <span className="asset-cell"><TokenGlyph symbol={f.symbol || '?'} logo={f.logo} /><span><strong>{f.name || 'Network name'}</strong><small>{f.symbol.toUpperCase() || 'SYMBOL'} · chain {f.chainId || '?'}</small></span></span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!f.rpcUrl || !f.chainId || !f.symbol}
            onClick={() => { setWalletMsg(''); addNetworkToWallet(body()).then(() => setWalletMsg('Added to your wallet.'), (e: Error) => setWalletMsg(e.message)) }}>
            Add to MetaMask
          </button>
        </div>
        {walletMsg && <p className="muted" role="status">{walletMsg}</p>}
        {error && <p className="form-error" role="alert">{error.message}</p>}

        <footer className="drawer-foot">
          {!isNew && (confirmDel ? (
            <button type="button" className="btn btn-danger" disabled={del.isPending} onClick={() => del.mutate(net!.id!, { onSuccess: () => onDone(`${net!.name} deleted`) })}>
              {del.isPending ? 'Deleting…' : `Delete ${net!.name} for good`}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost danger-text" onClick={() => setConfirmDel(true)}>Delete</button>
          ))}
          <span className="grow" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Checking the RPC…' : isNew ? 'Add network' : 'Save changes'}</button>
        </footer>
      </form>
    </dialog>
  )
}
