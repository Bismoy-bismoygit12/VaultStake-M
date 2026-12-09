import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { WagmiProvider } from 'wagmi'
import { router } from './router'
import { ThemeProvider } from './theme'
import { queryClient } from './api'
import { loadNetworks, wagmiConfig } from './wagmi'
import './styles.css'

// Admin-added networks have to be in the wallet config before the first render.
loadNetworks().finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </WagmiProvider>
  </StrictMode>,
))
