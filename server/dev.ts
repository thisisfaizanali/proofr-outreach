import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { MemoryStore } from './store.js'

// Local API for `npm run dev:api`. Vite proxies /api here. Data is kept in memory only.
const port = 8787
serve({ fetch: createApp(new MemoryStore()).fetch, port }, () => {
  console.log(`API on http://localhost:${port}/api (memory store)`)
})
