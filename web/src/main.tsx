import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { WagmiProvider } from 'wagmi'
import { router } from './router'
import { ThemeProvider } from './theme'
import { queryClient } from './api'
import { loadNetworks, wagmiConfig } from './wagmi'
import './styles.css'

/** Shows a message with a reload button instead of a blank page if anything throws while rendering. */
class Crash extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null }
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) } }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
        <div>
          <p>Something went wrong on this page.</p>
          <p className="muted" style={{ fontSize: 13 }}>{this.state.err}</p>
          <button className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
}

// Admin-added networks have to be in the wallet config before the first render.
loadNetworks().finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </WagmiProvider>
    </Crash>
  </StrictMode>,
))
