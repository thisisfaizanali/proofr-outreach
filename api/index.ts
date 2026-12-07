import { createApp } from '../server/app.js'
import { PgStore } from '../server/pg.js'
import { MemoryStore } from '../server/store.js'

// The one Vercel Function. vercel.json rewrites /api/(.*) here; the Hono app routes by the request path.
// DATABASE_URL comes from the Neon integration in Vercel; without it the API runs on memory.
const url = process.env.DATABASE_URL
const app = createApp(url ? new PgStore(url) : new MemoryStore())

export default {
  fetch(request: Request) {
    return app.fetch(request)
  },
}
