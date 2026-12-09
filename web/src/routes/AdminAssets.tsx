import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ApiError, useAdminAssets, useDeleteAsset, useSaveAsset, useToggleAsset, type AssetInput } from '../api'
import { TokenGlyph } from '../components/TokenGlyph'
import { usd, type AssetKind } from '../data'
import { NETWORKS } from '../wagmi'

type Draft = AssetInput & { id?: string }
const empty: Draft = {
  kind: 'token', name: '', symbol: '', network: 'Ethereum', contract: '', decimals: 18,
  price: 0, change24h: 0, apy: 0, tvl: 0, active: true, logo: '',
}

export function AdminAssetsPage() {
  const nav = useNavigate()
  const list = useAdminAssets()
  const toggle = useToggleAsset()
  const [editing, setEditing] = useState<Draft | null>(null)
  const [flash, setFlash] = useState('')

  // Session expired while on the page: back to sign in
  const err = list.error ?? toggle.error
  useEffect(() => { if (err instanceof ApiError && err.status === 401) nav({ to: '/admin' }) }, [err, nav])

  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(''), 2600) }
  const assets = list.data ?? []
  const coins = assets.filter(a => a.kind === 'coin').length

  return (
    <>
      <header className="admin-head">
        <div>
          <h1>Coins and tokens</h1>
          <p className="muted">
            {list.isPending ? 'Loading…' : `${assets.length} listed: ${coins} coin${coins === 1 ? '' : 's'}, ${assets.length - coins} token${assets.length - coins === 1 ? '' : 's'}.`} Hidden assets don’t appear on the site.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({ ...empty })}>Add asset</button>
      </header>

      {flash && <div className="toast" role="status">{flash}</div>}
      {err && !(err instanceof ApiError && err.status === 401) && <p className="form-error" role="alert">{err.message}</p>}

      <div className="table-wrap">
        <table className="data admin-table">
          <thead>
            <tr>
              <th scope="col">Asset</th><th scope="col" className="hide-sm">Type</th><th scope="col" className="hide-sm">Network</th>
              <th scope="col" className="r hide-xs">Price</th><th scope="col" className="r hide-xxs">Rate</th>
              <th scope="col">Shown on site</th><th scope="col"><span className="sr">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            {assets.map(a => (
              <tr key={a.id} className={a.active ? '' : 'is-off'}>
                <td><span className="asset-cell"><TokenGlyph symbol={a.symbol} logo={a.logo} /><span><strong>{a.symbol}</strong><small>{a.name}</small></span></span></td>
                <td className="hide-sm"><span className={`tag tag-${a.kind}`}>{a.kind === 'coin' ? 'Coin' : 'Token'}</span></td>
                <td className="hide-sm">{a.network}</td>
                <td className="r num hide-xs">{usd(a.price)}</td>
                <td className="r num hide-xxs">{a.apy.toFixed(2)}%</td>
                <td>
                  <button
                    className={`toggle ${a.active ? 'on' : ''}`}
                    role="switch" aria-checked={a.active} aria-label={`Show ${a.symbol} on site`}
                    onClick={() => toggle.mutate({ id: a.id, active: !a.active }, { onSuccess: () => say(`${a.symbol} ${a.active ? 'hidden' : 'shown'} on the site`) })}
                  ><span /></button>
                </td>
                <td className="r"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(a)}>Edit</button></td>
              </tr>
            ))}
            {!list.isPending && assets.length === 0 && (
              <tr><td colSpan={7} className="empty-row">No coins or tokens yet. Use Add asset to list the first one.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AssetDrawer asset={editing} onClose={() => setEditing(null)} onDone={m => { setEditing(null); say(m) }} />
    </>
  )
}

function AssetDrawer({ asset, onClose, onDone }: { asset: Draft | null; onClose: () => void; onDone: (msg: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [f, setF] = useState<Draft>(empty)
  const save = useSaveAsset()
  const del = useDeleteAsset()
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    const d = ref.current!
    if (asset) { setF({ ...asset, contract: asset.contract ?? '' }); save.reset(); del.reset(); setConfirmDel(false); if (!d.open) d.showModal() }
    else if (d.open) d.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset])
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setF(x => ({ ...x, [k]: v }))
  const isNew = !asset?.id
  const error = save.error ?? del.error

  return (
    <dialog ref={ref} className="drawer" onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          const body = { ...f, symbol: f.symbol.toUpperCase().trim(), contract: f.kind === 'coin' ? null : (f.contract || '').trim(), logo: (f.logo || '').trim() || null }
          save.mutate(body, { onSuccess: a => onDone(`${a.symbol} ${isNew ? 'added' : 'saved'}`) })
        }}
      >
        <header className="modal-head">
          <h2>{isNew ? 'Add asset' : `Edit ${asset?.symbol}`}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>

        <fieldset className="kind-pick">
          <legend>Type</legend>
          {(['coin', 'token'] as AssetKind[]).map(k => (
            <label key={k} className={f.kind === k ? 'on' : ''}>
              <input type="radio" name="kind" checked={f.kind === k} onChange={() => set('kind', k)} />
              <strong>{k === 'coin' ? 'Coin' : 'Token'}</strong>
              <small>{k === 'coin' ? 'Native to its own chain, like ETH or BTC' : 'A contract on a chain, like USDC on Ethereum'}</small>
            </label>
          ))}
        </fieldset>

        <div className="form-grid">
          <label className="field"><span>Name</span><input required maxLength={60} value={f.name} onChange={e => set('name', e.target.value)} placeholder="USD Coin" /></label>
          <label className="field"><span>Symbol</span><input required maxLength={10} pattern="[A-Za-z0-9.]+" value={f.symbol} onChange={e => set('symbol', e.target.value)} placeholder="USDC" /></label>
          <label className="field"><span>Network</span>
            <select value={f.network} onChange={e => set('network', e.target.value)}>{NETWORKS.map(n => <option key={n}>{n}</option>)}</select>
          </label>
          <label className="field"><span>Decimals</span><input type="number" min={0} max={36} required value={f.decimals} onChange={e => set('decimals', +e.target.value)} /></label>
          {f.kind === 'token' && (
            <label className="field span-2"><span>Contract address</span>
              <input required pattern="^0x[a-fA-F0-9]{40}$" title="0x followed by 40 hex characters" value={f.contract ?? ''} onChange={e => set('contract', e.target.value.trim())} placeholder="0x…" className="mono" />
            </label>
          )}
          <label className="field"><span>Price in USD</span><input type="number" step="any" min={0} required value={f.price} onChange={e => set('price', +e.target.value)} /></label>
          <label className="field"><span>Savings rate, % a year</span><input type="number" step="0.01" min={0} max={100} value={f.apy} onChange={e => set('apy', +e.target.value)} /></label>
          <label className="field"><span>24h change, %</span><input type="number" step="0.01" min={-100} value={f.change24h} onChange={e => set('change24h', +e.target.value)} /></label>
          <label className="field"><span>Total value locked, USD</span><input type="number" step="any" min={0} value={f.tvl} onChange={e => set('tvl', +e.target.value)} /></label>
          <label className="field span-2"><span>Logo link (optional)</span>
            <input type="url" maxLength={500} pattern="https://.+" title="A full https:// image link" value={f.logo ?? ''} onChange={e => set('logo', e.target.value)} placeholder="Leave empty to use the real logo found by symbol" />
          </label>
        </div>

        <label className="check-row">
          <input type="checkbox" checked={f.active} onChange={e => set('active', e.target.checked)} />
          Show on the site
        </label>

        <div className="preview-row">
          <span className="muted">Preview</span>
          <span className="asset-cell"><TokenGlyph symbol={f.symbol || '?'} logo={f.logo} /><span><strong>{f.symbol.toUpperCase() || 'SYMBOL'}</strong><small>{f.name || 'Name'} on {f.network}</small></span></span>
        </div>

        {error && <p className="form-error" role="alert">{error.message}</p>}

        <footer className="drawer-foot">
          {!isNew && (confirmDel ? (
            <button type="button" className="btn btn-danger" disabled={del.isPending}
              onClick={() => del.mutate(asset!.id!, { onSuccess: () => onDone(`${asset!.symbol} deleted`) })}>
              {del.isPending ? 'Deleting…' : `Delete ${asset!.symbol} for good`}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost danger-text" onClick={() => setConfirmDel(true)}>Delete</button>
          ))}
          <span className="grow" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : isNew ? 'Add asset' : 'Save changes'}</button>
        </footer>
      </form>
    </dialog>
  )
}


