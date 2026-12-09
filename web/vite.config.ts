import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Wallet apps' built-in browsers (MetaMask, Trust) often run an older system WebView; compile down so they can run it.
  build: { target: ['es2020', 'chrome87', 'safari14', 'firefox78', 'edge88'] },
  server: {
    port: 5180,
    // The API (mosswire/server) runs on 5181; same-origin /api keeps the admin cookie first-party.
    proxy: { '/api': { target: 'http://localhost:5181', changeOrigin: false } },
  },
  preview: { port: 5180, proxy: { '/api': 'http://localhost:5181' } },
})
