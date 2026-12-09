import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi'


// Wallet state for the whole app, backed by wagmi + viem. MetaMask (injected) is the primary wallet.
interface WalletState {
  address: `0x${string}` | null
  chainId: number | undefined
  chainName: string | undefined
  status: 'idle' | 'connecting' | 'connected'
  hasMetaMask: boolean
  hasInjected: boolean
  error: string | null
  modalOpen: boolean
  openModal: () => void
  closeModal: () => void
  connect: (which?: 'metaMask' | 'injected') => void
  disconnect: () => void
  switchChain: (chainId: number) => void
}

const Ctx = createContext<WalletState | null>(null)

type Eth = { isMetaMask?: boolean; providers?: { isMetaMask?: boolean }[] }
const detect = () => {
  const eth = (window as unknown as { ethereum?: Eth }).ethereum
  return { hasInjected: !!eth, hasMetaMask: !!eth && (!!eth.isMetaMask || !!eth.providers?.some(p => p.isMetaMask)) }
}

function friendly(e: Error | null): string | null {
  if (!e) return null
  const m = e.message || ''
  if (/rejected|denied|4001/i.test(m)) return 'You closed the request in your wallet. Try again when you are ready.'
  if (/already pending|-32002/i.test(m)) return 'MetaMask already has a request open. Open MetaMask to finish it.'
  if (/not found|ProviderNotFound/i.test(m)) return 'No wallet found in this browser. Install MetaMask, then reload this page.'
  return m.split('\n')[0].slice(0, 160)
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const account = useAccount()
  const { connectors, connect, status: connectStatus, error, reset } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChain } = useSwitchChain()
  const [modalOpen, setModalOpen] = useState(false)
  const [env, setEnv] = useState(detect)

  // Some wallets inject a moment after load
  useEffect(() => { const t = setTimeout(() => setEnv(detect()), 600); return () => clearTimeout(t) }, [])
  useEffect(() => { if (account.isConnected) setModalOpen(false) }, [account.isConnected])

  const status: WalletState['status'] =
    account.isConnected ? 'connected' : account.isConnecting || account.isReconnecting || connectStatus === 'pending' ? 'connecting' : 'idle'

  return (
    <Ctx.Provider
      value={{
        address: account.address ?? null,
        chainId: account.chainId,
        chainName: account.chain?.name,
        status,
        ...env,
        error: friendly(error),
        modalOpen,
        openModal: () => { reset(); setModalOpen(true) },
        closeModal: () => setModalOpen(false),
        connect: (which = 'metaMask') => {
          // No wallet in this browser (a phone's Chrome or Safari): hand over to the MetaMask app.
          const c = which === 'metaMask' && !env.hasInjected ? connectors.find(x => x.id === 'metaMaskSDK') : which === 'metaMask' ? connectors[0] : connectors[1]
          if (c) connect({ connector: c })
        },
        disconnect: () => disconnect(),
        switchChain: chainId => switchChain({ chainId: chainId as 1 }),
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export const useWallet = () => useContext(Ctx)!
export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

/** Asks MetaMask (or any injected wallet) to add a network and switch to it. */
export async function addNetworkToWallet(n: { chainId: number; name: string; rpcUrl: string; symbol: string; decimals: number; explorerUrl?: string | null; logo?: string | null }) {
  const eth = (window as unknown as { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum
  if (!eth) throw new Error('No wallet found in this browser. Install MetaMask, then reload this page.')
  try {
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: `0x${n.chainId.toString(16)}`,
        chainName: n.name,
        rpcUrls: [n.rpcUrl],
        nativeCurrency: { name: n.symbol, symbol: n.symbol, decimals: n.decimals },
        ...(n.explorerUrl ? { blockExplorerUrls: [n.explorerUrl] } : {}),
        ...(n.logo ? { iconUrls: [n.logo] } : {}),
      }],
    })
  } catch (e) {
    throw new Error(friendly(e as Error) ?? 'The wallet did not add the network.')
  }
}
