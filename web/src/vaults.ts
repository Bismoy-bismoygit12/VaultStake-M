import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { erc20Abi, formatUnits, parseEventLogs, parseUnits, type Hash } from 'viem'
import { deployContract, estimateFeesPerGas, getBalance, readContract, sendTransaction, simulateContract, watchAsset, switchChain, waitForTransactionReceipt, writeContract as sendTx, getAccount } from 'wagmi/actions'
import { api } from './api'
import { FixedVault, MossEthVault, MossLaunch, MossVault, TestUSD } from './contracts.gen'
import { chains, wagmiConfig , testnetIds } from './wagmi'

/** A MossVault deployed from Admin → Vaults. */
export interface Vault {
  id: string; name: string; chainId: number; address: `0x${string}`
  assetAddress: `0x${string}`; assetSymbol: string; assetDecimals: number; shareSymbol: string
  faucet: boolean; enabled: boolean
  /** savings: variable rate, withdraw any time. fixed: rate locked at supply, paid at `maturity`. */
  kind: 'savings' | 'fixed' | 'native'; maturity: string | null
}
export type VaultInput = Omit<Vault, 'id'>

export const vaultAbi = MossVault.abi
export const testUsdAbi = TestUSD.abi
export const fixedAbi = FixedVault.abi
export const ethVaultAbi = MossEthVault.abi
/** Vault for the network's own coin (ETH on Sepolia): no token address, no approve step. */
export const NATIVE = '0x0000000000000000000000000000000000000000' as const
const abiOf = (v: Vault) => (v.kind === 'fixed' ? fixedAbi : v.kind === 'native' ? ethVaultAbi : vaultAbi) as typeof vaultAbi
export const fmtDate = (iso: string | number) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export const chainName = (id: number) => chains.find(c => c.id === id)?.name ?? `chain ${id}`
export const txLink = (chainId: number, hash: string) => {
  const url = chains.find(c => c.id === chainId)?.blockExplorers?.default.url
  return url ? `${url.replace(/\/$/, '')}/tx/${hash}` : null
}
export const addrLink = (chainId: number, a: string) => {
  const url = chains.find(c => c.id === chainId)?.blockExplorers?.default.url
  return url ? `${url.replace(/\/$/, '')}/address/${a}` : null
}

// ── API
export const usePublicVaults = () =>
  useQuery({ queryKey: ['vaults'], queryFn: () => api<{ vaults: Vault[] }>('/vaults').then(r => r.vaults), staleTime: 60_000 })
export const useAdminVaults = () =>
  useQuery({ queryKey: ['admin', 'vaults'], queryFn: () => api<{ vaults: Vault[] }>('/admin/vaults').then(r => r.vaults) })

export function useRegisterVault() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: VaultInput) => api<{ vault: Vault }>('/admin/vaults', { method: 'POST', body: JSON.stringify(v) }).then(r => r.vault),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'vaults'] }); qc.invalidateQueries({ queryKey: ['vaults'] }) },
  })
}
export function useUpdateVault() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...b }: { id: string; enabled?: boolean; name?: string }) => api(`/admin/vaults/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['admin', 'vaults'] }); qc.invalidateQueries({ queryKey: ['vaults'] }) },
  })
}
export function useDeleteVault() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/vaults/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'vaults'] }); qc.invalidateQueries({ queryKey: ['vaults'] }) },
  })
}

// ── On-chain reads
export interface VaultState { rateBps: number; totalAssets: number; reserve: number; depositsOpen: boolean; owner: string }
export function useVaultState(v: Vault | null) {
  return useQuery({
    queryKey: ['vault-state', v?.chainId, v?.address],
    enabled: !!v,
    refetchInterval: 20_000,
    queryFn: async (): Promise<VaultState> => {
      const r = (fn: string) => readContract(wagmiConfig, { address: v!.address, abi: abiOf(v!) as typeof vaultAbi, functionName: fn as 'rateBps', chainId: v!.chainId as 1 })
      const fixed = v!.kind === 'fixed'
      const [rate, total, reserve, open, owner] = await Promise.all([r('rateBps'), r(fixed ? 'committed' : 'totalAssets'), r(fixed ? 'freeReserve' : 'reserve'), r('depositsOpen'), r('owner')])
      const n = (x: unknown) => Number(formatUnits(x as bigint, v!.assetDecimals))
      return { rateBps: Number(rate), totalAssets: n(total), reserve: n(reserve), depositsOpen: open as unknown as boolean, owner: owner as unknown as string }
    },
  })
}

/** The account's position in a vault: shares and what they are worth now, plus their wallet balance of the asset. */
export function usePosition(v: Vault | null, account: `0x${string}` | null) {
  return useQuery({
    queryKey: ['vault-pos', v?.chainId, v?.address, account, v?.kind],
    enabled: !!v && !!account,
    refetchInterval: 15_000,
    queryFn: async () => {
      const c = { chainId: v!.chainId as 1 }
      const shares = v!.kind === 'fixed' ? 0n : await readContract(wagmiConfig, { ...c, address: v!.address, abi: vaultAbi, functionName: 'balanceOf', args: [account!] }) as bigint
      const [worth, wallet, allowance, lastFaucet] = await Promise.all([
        shares ? readContract(wagmiConfig, { ...c, address: v!.address, abi: abiOf(v!), functionName: 'convertToAssets', args: [shares] }) as Promise<bigint> : Promise.resolve(0n),
        v!.kind === 'native' ? getBalance(wagmiConfig, { ...c, address: account! }).then(b => b.value) : readContract(wagmiConfig, { ...c, address: v!.assetAddress, abi: erc20Abi, functionName: 'balanceOf', args: [account!] }),
        v!.kind === 'native' ? Promise.resolve(2n ** 255n) : readContract(wagmiConfig, { ...c, address: v!.assetAddress, abi: erc20Abi, functionName: 'allowance', args: [account!, v!.address] }),
        v!.faucet ? readContract(wagmiConfig, { ...c, address: v!.assetAddress, abi: testUsdAbi, functionName: 'lastFaucet', args: [account!] }) as Promise<bigint> : Promise.resolve(0n),
      ])
      const n = (x: bigint) => Number(formatUnits(x, v!.assetDecimals))
      // When the faucet can be used again (ms since epoch); 0 = now.
      const faucetAt = lastFaucet ? (Number(lastFaucet) + 3600) * 1000 : 0
      return { shares, worth: n(worth), wallet: n(wallet), walletRaw: wallet, allowance, faucetAt }
    },
  })
}

// ── Transactions (the connected wallet signs every one)
// Each call is simulated first: one that would revert stops here with the contract's reason,
// instead of MetaMask showing "This transaction is likely to fail".
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function writeContract(config: typeof wagmiConfig, args: any): Promise<Hash> {
  const acc = getAccount(config)
  const { request } = await simulateContract(config, { ...args, account: acc.address })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return sendTx(config, { ...request, gasPrice: undefined, ...(await fees(args.chainId)) } as any)
}
/**
 * The fee to offer, from the network's own current base fee, with a small tip so it is picked up in seconds.
 * Without this MetaMask fills in its own "market" guess, which on testnets is often thousands of times the real
 * price and shows a red network-fee warning.
 */
async function fees(chainId: number) {
  try {
    const f = await estimateFeesPerGas(wagmiConfig, { chainId: chainId as 1 })
    const tip = f.maxPriorityFeePerGas > 50_000_000n ? f.maxPriorityFeePerGas : 50_000_000n // at least 0.05 gwei
    return { maxPriorityFeePerGas: tip, maxFeePerGas: f.maxFeePerGas * 2n + tip }
  } catch {
    return {} // let the wallet decide
  }
}
async function onChain(chainId: number) {
  const acc = getAccount(wagmiConfig)
  if (!acc.address) throw new Error('Connect your wallet first.')
  if (acc.chainId !== chainId) await switchChain(wagmiConfig, { chainId: chainId as 1 })
  return acc.address
}
async function confirm(chainId: number, hash: Hash) {
  const r = await waitForTransactionReceipt(wagmiConfig, { hash, chainId: chainId as 1 })
  if (r.status !== 'success') throw new Error('The transaction failed on chain.')
  return r
}

export async function deposit(v: Vault, amount: string, onStep: (s: string) => void) {
  const me = await onChain(v.chainId)
  const assets = parseUnits(amount, v.assetDecimals)
  if (v.kind === 'native') {
    onStep('Confirm the deposit in your wallet…')
    const h = await writeContract(wagmiConfig, { address: v.address, abi: ethVaultAbi, functionName: 'deposit', args: [me], value: assets, chainId: v.chainId as 1 })
    onStep('Waiting for the network…')
    await confirm(v.chainId, h)
    return h
  }
  const allowance = await readContract(wagmiConfig, { address: v.assetAddress, abi: erc20Abi, functionName: 'allowance', args: [me, v.address], chainId: v.chainId as 1 })
  if (allowance < assets) {
    onStep(`Approve ${v.assetSymbol} in your wallet…`)
    await confirm(v.chainId, await writeContract(wagmiConfig, { address: v.assetAddress, abi: erc20Abi, functionName: 'approve', args: [v.address, assets], chainId: v.chainId as 1 }))
  }
  onStep('Confirm the deposit in your wallet…')
  const hash = await writeContract(wagmiConfig, { address: v.address, abi: vaultAbi, functionName: 'deposit', args: [assets, me], chainId: v.chainId as 1 })
  onStep('Waiting for the network…')
  await confirm(v.chainId, hash)
  return hash
}

/** Withdraws `amount` of the asset, or everything when `all` is set (redeems every share, so no dust is left). */
export async function withdraw(v: Vault, amount: string, all: boolean, onStep: (s: string) => void) {
  const me = await onChain(v.chainId)
  onStep('Confirm the withdrawal in your wallet…')
  let hash: Hash
  if (all) {
    const shares = await readContract(wagmiConfig, { address: v.address, abi: abiOf(v), functionName: 'balanceOf', args: [me], chainId: v.chainId as 1 }) as bigint
    hash = await writeContract(wagmiConfig, { address: v.address, abi: abiOf(v), functionName: 'redeem', args: [shares, me, me], chainId: v.chainId as 1 })
  } else {
    hash = await writeContract(wagmiConfig, { address: v.address, abi: abiOf(v), functionName: 'withdraw', args: [parseUnits(amount, v.assetDecimals), me, me], chainId: v.chainId as 1 })
  }
  onStep('Waiting for the network…')
  await confirm(v.chainId, hash)
  return hash
}

export async function takeFaucet(v: Vault) {
  const me = await onChain(v.chainId)
  const last = await readContract(wagmiConfig, { address: v.assetAddress, abi: testUsdAbi, functionName: 'lastFaucet', args: [me], chainId: v.chainId as 1 }) as bigint
  const wait = Number(last) + 3600 - Math.floor(Date.now() / 1000)
  if (last && wait > 0) throw new Error(`The faucet gives 1,000 once an hour. This wallet can take more in ${Math.ceil(wait / 60)} min.`)
  return confirm(v.chainId, await writeContract(wagmiConfig, { address: v.assetAddress, abi: testUsdAbi, functionName: 'faucet', chainId: v.chainId as 1 }))
}

// ── Admin: deploy and manage
export async function deployTestUsd(chainId: number, name = 'Moss USD (test)', symbol = 'mUSD') {
  const me = await onChain(chainId)
  const hash = await deployContract(wagmiConfig, { ...(await fees(chainId)), abi: TestUSD.abi, bytecode: TestUSD.bytecode as `0x${string}`, args: [name, symbol, me], chainId: chainId as 1 })
  return (await confirm(chainId, hash)).contractAddress!
}

export async function deployVault(chainId: number, asset: `0x${string}`, name: string, symbol: string, ratePct: number) {
  const me = await onChain(chainId)
  const hash = await deployContract(wagmiConfig, { ...(await fees(chainId)),
    abi: MossVault.abi, bytecode: MossVault.bytecode as `0x${string}`, chainId: chainId as 1,
    args: [asset, name, symbol, BigInt(Math.round(ratePct * 100)), me],
  })
  return (await confirm(chainId, hash)).contractAddress!
}

/** A savings vault for the network's own coin (ETH on Sepolia). */
export async function deployEthVault(chainId: number, name: string, symbol: string, ratePct: number) {
  const me = await onChain(chainId)
  const hash = await deployContract(wagmiConfig, { ...(await fees(chainId)),
    abi: MossEthVault.abi, bytecode: MossEthVault.bytecode as `0x${string}`, chainId: chainId as 1,
    args: [name, symbol, BigInt(Math.round(ratePct * 100)), me],
  })
  return (await confirm(chainId, hash)).contractAddress!
}

export async function readToken(chainId: number, token: `0x${string}`) {
  const c = { address: token, abi: erc20Abi, chainId: chainId as 1 }
  const [symbol, decimals] = await Promise.all([readContract(wagmiConfig, { ...c, functionName: 'symbol' }), readContract(wagmiConfig, { ...c, functionName: 'decimals' })])
  return { symbol, decimals }
}

export async function setRate(v: Vault, ratePct: number) {
  await onChain(v.chainId)
  return confirm(v.chainId, await writeContract(wagmiConfig, { address: v.address, abi: abiOf(v), functionName: 'setRate', args: [BigInt(Math.round(ratePct * 100))], chainId: v.chainId as 1 }))
}
export async function setDepositsOpen(v: Vault, open: boolean) {
  await onChain(v.chainId)
  return confirm(v.chainId, await writeContract(wagmiConfig, { address: v.address, abi: abiOf(v), functionName: 'setDepositsOpen', args: [open], chainId: v.chainId as 1 }))
}
/** Funds the interest reserve: a plain transfer of the asset into the vault. On a test token the owner mints it instead. */
export async function topUp(v: Vault, amount: string) {
  const me = await onChain(v.chainId)
  const value = parseUnits(amount, v.assetDecimals)
  const hash = v.kind === 'native'
    ? await sendTransaction(wagmiConfig, { to: v.address, value, chainId: v.chainId as 1, ...(await fees(v.chainId)) })
    : v.faucet
    ? await writeContract(wagmiConfig, { address: v.assetAddress, abi: testUsdAbi, functionName: 'mint', args: [v.address, value], chainId: v.chainId as 1 })
    : await writeContract(wagmiConfig, { address: v.assetAddress, abi: erc20Abi, functionName: 'transfer', args: [v.address, value], chainId: v.chainId as 1 })
  void me
  return confirm(v.chainId, hash)
}



/** Turns wallet and chain errors into one plain sentence. */
export function txError(e: unknown): string {
  const m = (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message || 'Something went wrong.'
  if (/rejected|denied|4001/i.test(m)) return 'You cancelled it in your wallet.'
  if (/insufficient funds/i.test(m)) return 'Not enough gas coin in your wallet for this transaction.'
  if (/FaucetCooldown/i.test(m)) return 'The faucet gives 1,000 once an hour, and this wallet already took its share. Try again later.'
  if (/ERC20InsufficientBalance/i.test(m)) return "That's more than this wallet holds."
  if (/ERC4626ExceededMaxDeposit/i.test(m)) return "This vault isn't taking new deposits right now."
  if (/ERC4626ExceededMax(Withdraw|Redeem)/i.test(m)) return "That's more than you have in this vault."
  if (/OwnableUnauthorizedAccount/i.test(m)) return 'Only the wallet that deployed this vault can do that.'
  if (/RateTooHigh/i.test(m)) return 'The rate can be at most 50%.'
  if (/ReserveTooLow/i.test(m)) return "The vault's interest reserve can't cover the fixed interest for that amount yet. Try less, or ask the owner to top it up."
  if (/Matured/i.test(m)) return 'This fixed vault has reached its maturity date, so it takes no new deposits.'
  if (/reverted/i.test(m)) return 'The network refused this transaction, so nothing was sent and no gas was spent. Check the amount and try again.'
  return m.split('\n')[0].slice(0, 180)
}

// ── Fixed-yield vaults
export interface FixedPosition { id: number; principal: number; interest: number; start: number; closed: boolean }

/** Interest a deposit of `amount` would lock in right now, read from the contract. */
export async function fixedQuote(v: Vault, amount: string) {
  const q = await readContract(wagmiConfig, { address: v.address, abi: fixedAbi, functionName: 'quote', args: [parseUnits(amount || '0', v.assetDecimals)], chainId: v.chainId as 1 }) as bigint
  return Number(formatUnits(q, v.assetDecimals))
}

export function useFixedPositions(v: Vault | null, account: `0x${string}` | null) {
  return useQuery({
    queryKey: ['fixed-pos', v?.chainId, v?.address, account],
    enabled: !!v && v.kind === 'fixed' && !!account,
    refetchInterval: 20_000,
    queryFn: async (): Promise<FixedPosition[]> => {
      const list = await readContract(wagmiConfig, { address: v!.address, abi: fixedAbi, functionName: 'positionsOf', args: [account!], chainId: v!.chainId as 1 }) as readonly { principal: bigint; interest: bigint; start: bigint; closed: boolean }[]
      const n = (x: bigint) => Number(formatUnits(x, v!.assetDecimals))
      return list.map((p, id) => ({ id, principal: n(p.principal), interest: n(p.interest), start: Number(p.start), closed: p.closed }))
    },
  })
}

export async function fixedDeposit(v: Vault, amount: string, onStep: (s: string) => void) {
  const me = await onChain(v.chainId)
  const assets = parseUnits(amount, v.assetDecimals)
  const allowance = await readContract(wagmiConfig, { address: v.assetAddress, abi: erc20Abi, functionName: 'allowance', args: [me, v.address], chainId: v.chainId as 1 })
  if (allowance < assets) {
    onStep(`Approve ${v.assetSymbol} in your wallet…`)
    await confirm(v.chainId, await writeContract(wagmiConfig, { address: v.assetAddress, abi: erc20Abi, functionName: 'approve', args: [v.address, assets], chainId: v.chainId as 1 }))
  }
  onStep('Confirm the deposit in your wallet…')
  const hash = await writeContract(wagmiConfig, { address: v.address, abi: fixedAbi, functionName: 'deposit', args: [assets], chainId: v.chainId as 1 })
  onStep('Waiting for the network…')
  await confirm(v.chainId, hash)
  return hash
}

export async function fixedWithdraw(v: Vault, id: number, onStep: (s: string) => void) {
  await onChain(v.chainId)
  onStep('Confirm in your wallet…')
  const hash = await writeContract(wagmiConfig, { address: v.address, abi: fixedAbi, functionName: 'withdraw', args: [BigInt(id)], chainId: v.chainId as 1 })
  onStep('Waiting for the network…')
  await confirm(v.chainId, hash)
  return hash
}

export async function deployFixedVault(chainId: number, asset: `0x${string}`, name: string, ratePct: number, maturity: Date) {
  const me = await onChain(chainId)
  const hash = await deployContract(wagmiConfig, { ...(await fees(chainId)),
    abi: FixedVault.abi, bytecode: FixedVault.bytecode as `0x${string}`, chainId: chainId as 1,
    args: [asset, name, BigInt(Math.round(ratePct * 100)), BigInt(Math.floor(maturity.getTime() / 1000)), me],
  })
  return (await confirm(chainId, hash)).contractAddress!
}

/** Asks the wallet to show this vault's token (e.g. test mUSD) in its token list, switching to its network first. */
export async function addTokenToWallet(v: Vault) {
  await onChain(v.chainId)
  const ok = await watchAsset(wagmiConfig, { type: 'ERC20', options: { address: v.assetAddress, symbol: v.assetSymbol, decimals: v.assetDecimals } })
  if (!ok) throw new Error('The wallet did not add the token.')
}

/** Wallet balance of every token the vaults use (e.g. test mUSD on Sepolia), so Portfolio lists it. */
export function useVaultTokenBalances(account: `0x${string}` | null | undefined, vaults: Vault[]) {
  const tokens = [...new Map(vaults.filter(v => v.kind !== 'native').map(v => [`${v.chainId}:${v.assetAddress.toLowerCase()}`, v])).values()]
  return useQuery({
    queryKey: ['vault-tokens', account, tokens.map(t => t.chainId + t.assetAddress).join()],
    enabled: !!account && tokens.length > 0,
    refetchInterval: 20_000,
    queryFn: async () => {
      const rows = await Promise.all(tokens.map(async v => {
        try {
          const b = await readContract(wagmiConfig, { address: v.assetAddress, abi: erc20Abi, functionName: 'balanceOf', args: [account!], chainId: v.chainId as 1 })
          return { key: `${v.chainId}:${v.assetAddress}`, chainId: v.chainId, chain: chainName(v.chainId), symbol: v.assetSymbol, amount: Number(formatUnits(b, v.assetDecimals)), testnet: testnetIds.has(v.chainId) || v.faucet }
        } catch { return null }
      }))
      return rows.filter((r): r is NonNullable<typeof r> => !!r)
    },
  })
}

/**
 * Sets up many coins in one wallet confirmation: deploys MossLaunch, whose constructor creates a test token and
 * vault for each coin (or an ETH vault for the network's own coin) and funds their interest reserves.
 */
export async function launchCoins(chainId: number, coins: { name: string; symbol: string; ratePct: number; native: boolean }[], nativeReserve: string) {
  await onChain(chainId)
  const value = coins.some(c => c.native) ? parseUnits(nativeReserve || '0', 18) : 0n
  const hash = await deployContract(wagmiConfig, { ...(await fees(chainId)),
    abi: MossLaunch.abi, bytecode: MossLaunch.bytecode as `0x${string}`, chainId: chainId as 1, value,
    args: [coins.map(c => ({ name: c.name, symbol: c.symbol, rateBps: BigInt(Math.round(c.ratePct * 100)), native: c.native }))],
  })
  const r = await confirm(chainId, hash)
  return parseEventLogs({ abi: MossLaunch.abi, logs: r.logs, eventName: 'Launched' }).map(l => l.args as { symbol: string; vault: `0x${string}`; token: `0x${string}`; native: boolean })
}
