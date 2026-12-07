import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // `npm run dev:api` serves the API on 8787. Without it the app falls back to this browser.
  server: { proxy: { '/api': 'http://localhost:8787' } },
})
