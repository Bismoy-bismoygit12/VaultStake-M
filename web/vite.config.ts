import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    // The API (mosswire/server) runs on 5181; same-origin /api keeps the admin cookie first-party.
    proxy: { '/api': { target: 'http://localhost:5181', changeOrigin: false } },
  },
  preview: { port: 5180, proxy: { '/api': 'http://localhost:5181' } },
})
