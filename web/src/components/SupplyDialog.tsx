import { useEffect, useRef, useState } from 'react'
import { erc20Abi, formatUnits } from 'viem'
import { useBalance, useReadContract } from 'wagmi'
import { type Opportunity } from '../data'
import { usePublicAssets } from '../api'
import { fmtAmount } from '../balances'
import { useWallet } from '../wallet'
import { chains, networkChainId } from '../wagmi'
import { RiskBar } from './AppLayout'
import { addTokenToWallet, chainName, deposit, fixedDeposit, fixedQuote, fmtDate, takeFaucet, txError, txLink, usePosition, usePublicVaults, useVaultState, type Vault } from '../vaults'

/** The vault an Earn row supplies into: same token, preferring the row's network, then the wallet's. */
export function pickVault(vaults: Vault[], opp: Opportunity | null, walletChain?: number): Vault | null {
  if (!opp) return null
  // The Fixed Yield card supplies into a fixed vault; everything else into a savings vault.
  const fixed = opp.id === 'fix'
  vaults = vaults.filter(v => fixed ? v.kind === 'fixed' : v.kind !== 'fixed')
  const sym = (opp.action.split(' ')[1] || opp.symbol || '').toUpperCase()
  const same = vaults.filter(v => v.assetSymbol.toUpperCase() === sym)
  return same.find(v => v.chainId === networkChainId[opp.network]) ?? same.find(v => v.chainId === walletChain) ?? same[0] ?? null
}

/**
 * The connected wallet's real balance of the token an Earn row supplies.
 * Tokens are read by the contract listed in Admin → Coins and tokens; a chain's own coin (ETH) by its native balance.
 */
// VaultStake's own tokens: no contracts deployed yet, so there is nothing to read.
const IN_HOUSE = new Set(['MOSS', 'MUSD', 'SMUSD', 'FMUSD', 'STMUSD', 'CNPY', 'ROOT'])

function useSupplyBalance(opp: Opportunity | null, address: `0x${string}` | null) {
  const assets = usePublicAssets().data ?? []
  const sym = (opp?.action.split(' ')[1] || opp?.symbol || '').toUpperCase()
  const chainId = opp ? networkChainId[opp.network] : undefined
  const native = !!chainId && chains.find(c => c.id === chainId)?.nativeCurrency.symbol.toUpperCase() === sym
  const asset = assets.find(a => a.kind === 'token' && a.contract && a.symbol.toUpperCase() === sym && a.network === opp?.network)
  const nat = useBalance({ address: address ?? undefined, chainId: chainId as 1, query: { enabled: !!address && native } })
  const tok = useReadContract({
    address: asset?.contract as `0x${string}`, abi: erc20Abi, functionName: 'balanceOf', args: [address!], chainId: chainId as 1,
    query: { enabled: !!address && !!asset && !!chainId },
  })
  if (!address || !opp) return { state: 'none' as const }
  if (native) return nat.data ? { state: 'ok' as const, amount: Number(formatUnits(nat.data.value, nat.data.decimals)) } : { state: nat.isError ? 'error' as const : 'loading' as const }
  if (!asset && IN_HOUSE.has(sym)) return { state: 'soon' as const }
  if (!asset || !chainId) return { state: 'unlisted' as const }
  if (tok.data != null) return { state: 'ok' as const, amount: Number(formatUnits(tok.data as bigint, asset.decimals)) }
  return { state: tok.isError ? 'error' as const : 'loading' as const }
}
export function SupplyDialog({ opp, onClose }: { opp: Opportunity | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [amt, setAmt] = useState('')
  const w = useWallet()
  useEffect(() => {
    const d = ref.current!
    if (opp) { setAmt(''); if (!d.open) d.showModal() } else if (d.open) d.close()
  }, [opp])
  const token = opp?.action.split(' ')[1] ?? 'mUSD'
  const n = parseFloat(amt) || 0
  const me = w.status === 'connected' ? w.address : null
  const vault = pickVault(usePublicVaults().data ?? [], opp, w.chainId)
  const pos = usePosition(vault, me)
  const vs = useVaultState(vault)
  const [step, setStep] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState<string | null>(null)
  useEffect(() => { setStep(''); setErr(''); setDone(null) }, [opp])
  const listed = useSupplyBalance(vault ? null : opp, me)
  const bal: typeof listed = vault
    ? !me ? { state: 'none' } : pos.data ? { state: 'ok', amount: pos.data.wallet } : { state: pos.isError ? 'error' : 'loading' }
    : listed
  const rate = vault && vs.data ? vs.data.rateBps / 100 : opp?.rate ?? null
  const closed = !!vs.data && !vs.data.depositsOpen
  const fixed = vault?.kind === 'fixed'
  // Fixed vaults: interest locked for this amount right now, read from the contract.
  const [locked, setLocked] = useState<number | null>(null)
  useEffect(() => {
    if (!fixed || !vault || !n) { setLocked(null); return }
    let live = true
    const t = setTimeout(() => fixedQuote(vault, amt).then(q => live && setLocked(q), () => live && setLocked(null)), 250)
    return () => { live = false; clearTimeout(t) }
  }, [fixed, vault, amt, n])
  const supply = () => {
    if (!vault) return
    setErr(''); setDone(null)
    ;(fixed ? fixedDeposit(vault, amt, setStep) : deposit(vault, amt, setStep)).then(h => { setDone(h); setAmt(''); pos.refetch(); vs.refetch() }, e => setErr(txError(e))).finally(() => setStep(''))
  }
  const [tokenMsg, setTokenMsg] = useState('')
  const addToken = () => { if (!vault) return; setTokenMsg(''); addTokenToWallet(vault).then(() => setTokenMsg(`${vault.assetSymbol} is now in your wallet's token list.`), e => setTokenMsg(txError(e))) }
  const faucet = () => {
    if (!vault) return
    setErr(''); setStep('Confirm in your wallet…')
    takeFaucet(vault).then(() => { pos.refetch(); setTokenMsg('Got 1,000 test ' + vault.assetSymbol + '. Add it to MetaMask to see it there too.') }, e => setErr(txError(e))).finally(() => setStep(''))
  }
  const balText = bal.state === 'ok' ? `${fmtAmount(bal.amount)} ${token}` : bal.state === 'loading' ? 'Reading…' : bal.state === 'unlisted' ? 'Not listed' : bal.state === 'soon' ? 'Not live yet' : bal.state === 'error' ? 'Could not read' : '–'
  const over = bal.state === 'ok' && n > bal.amount
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onClick={e => e.target === ref.current && onClose()}>
      {opp && (
        <div className="modal-body">
          <header className="modal-head"><h2>{opp.name}</h2><button className="icon-btn" onClick={onClose} aria-label="Close">×</button></header>
          <div className="widget-box">
            <div className="wb-row"><small>Supply</small><small>Balance: {balText}{bal.state === 'ok' && bal.amount > 0 && <button type="button" className="max-btn" onClick={() => setAmt(String(Math.floor(bal.amount * 1e6) / 1e6))}>Max</button>}</small></div>
            <div className="wb-row">
              <input className="wb-input" inputMode="decimal" placeholder="0.00" value={amt} onChange={e => setAmt(e.target.value.replace(/[^0-9.]/g, ''))} aria-label="Amount" />
              <span className="tok-pill">{token}</span>
            </div>
          </div>
          {bal.state === 'unlisted' && <p className="muted small-note">VaultStake can't read your {token} on {opp.network} yet. Add {token} on {opp.network} in Admin → Coins and tokens.</p>}
          {!vault && bal.state === 'soon' && <p className="muted small-note">{token} is VaultStake's own token. Its contract isn't live yet, so there is no balance to read.</p>}
          {over && <p className="form-error" role="alert">That's more than the {fmtAmount(bal.state === 'ok' ? bal.amount : 0)} {token} in this wallet.</p>}
          <dl className="kv">
            <div><dt>{fixed ? 'Locked rate' : 'Rate'}</dt><dd>{rate == null ? 'Points only' : rate.toFixed(2) + '% APY'}</dd></div>
            {fixed && vault?.maturity
              ? <>
                  <div><dt>Maturity date</dt><dd>{fmtDate(vault.maturity)}</dd></div>
                  <div><dt>You get at maturity</dt><dd>{n ? `${fmtAmount(n + (locked ?? 0))} ${token}` : `0 ${token}`}</dd></div>
                </>
              : <div><dt>Earns in a year</dt><dd>{rate ? (n * rate / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '0'} {token}</dd></div>}
            {vault && <div><dt>Vault</dt><dd>{chainName(vault.chainId)}{!fixed && pos.data && pos.data.worth > 0 ? ` · you have ${fmtAmount(pos.data.worth)} in` : ''}</dd></div>}
            <div><dt>Risk</dt><dd><RiskBar level={opp.risk} /> {opp.risk}</dd></div>
          </dl>
          {vault?.faucet && me && pos.data && (pos.data.faucetAt > Date.now()
            ? <p className="muted small-note">This is a test vault. More free test {vault.assetSymbol} in {Math.max(1, Math.ceil((pos.data.faucetAt - Date.now()) / 60000))} min.</p>
            : <p className="muted small-note">This is a test vault. <button type="button" className="link-btn" disabled={!!step} onClick={faucet}>Get 1,000 free test {vault.assetSymbol}</button> to try it.</p>)}
          {vault && me && vault.kind !== 'native' && <p className="muted small-note">{tokenMsg || `Don't see ${vault.assetSymbol} in MetaMask?`} <button type="button" className="link-btn" onClick={addToken}>Add {vault.assetSymbol} to MetaMask</button></p>}
          {fixed && <p className="muted small-note">The rate is locked for this deposit. Leaving before the maturity date gives back what you put in, without the interest.</p>}
          {closed && <p className="muted small-note">This vault isn't taking new deposits right now.</p>}
          {err && <p className="form-error" role="alert">{err}</p>}
          {done && <p className="ok-note" role="status">{fixed ? 'Supplied. Your rate is locked and the deposit shows in Portfolio.' : "Supplied. It's earning now and shows in Portfolio."}{txLink(vault!.chainId, done) && <> <a href={txLink(vault!.chainId, done)!} target="_blank" rel="noreferrer noopener">View transaction</a></>}</p>}
          {w.status !== 'connected'
            ? <button className="btn-app btn-block" onClick={w.openModal}>Connect wallet</button>
            : !vault
              ? <button className="btn-app btn-block" disabled title="No vault is live for this token yet">Not live yet</button>
              : <button className="btn-app btn-block" disabled={!n || over || closed || !!step} onClick={supply}>
                  {step || (w.chainId !== vault.chainId ? `Switch to ${chainName(vault.chainId)} and supply` : `Supply ${token}`)}
                </button>}
        </div>
      )}
    </dialog>
  )
}
