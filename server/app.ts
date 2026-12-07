import { createHash, randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import domainsJson from '../src/data/domains.json' with { type: 'json' }
import emailsJson from '../src/data/emails.json' with { type: 'json' }
import startupsJson from '../src/data/startups.json' with { type: 'json' }
import type { DomainInfo, EmailGuess, Startup } from '../src/types.js'
import type { Store, StoredRecord } from './store.js'

const startups = startupsJson as Startup[]
const emails = emailsJson as EmailGuess[]
const domains = domainsJson as DomainInfo[]
const startupOf = new Map(startups.flatMap((s) => s.founders.map((f) => [f.id, s] as const)))

// Validation at the boundary. z.object strips unknown keys.
const short = z.string().max(300)
const list = z.array(z.string().max(120)).max(50)
const iso = z.iso.datetime()
const STATUSES = ['draft', 'sent', 'replied', 'follow-up', 'closed'] as const

export const profileSchema = z.object({
  name: short,
  email: short,
  headline: short,
  education: list,
  companies: list,
  skills: list,
  interests: list,
  roles: list,
  cities: list,
  pitch: z.string().max(280),
  cvText: z.string().max(50_000),
})

export const recordSchema = z.object({
  founderId: z.string().max(120),
  startupId: z.string().max(120),
  subject: short,
  body: z.string().max(5_000),
  facts: z.array(z.string().max(500)).max(20),
  status: z.enum(STATUSES),
  notes: z.string().max(2_000),
  createdAt: iso,
  updatedAt: iso,
  sentAt: iso.nullable(),
  history: z.array(z.object({ status: z.enum(STATUSES), at: iso })).max(200),
})

const profileBody = z.object({ profile: profileSchema, updatedAt: iso.optional() })
const recordBody = z.object({ record: recordSchema })

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export type MxProvider = 'google' | 'microsoft' | 'zoho' | 'other'
export interface LiveMx {
  mx: boolean
  provider: MxProvider | null
  hosts: string[]
  checkedAt: string
}

const providerOf = (hosts: string[]): MxProvider | null => {
  if (!hosts.length) return null
  const all = hosts.join(' ')
  if (/google|googlemail/.test(all)) return 'google'
  if (/outlook|microsoft/.test(all)) return 'microsoft'
  if (/zoho/.test(all)) return 'zoho'
  return 'other'
}

// A fresh MX lookup through Cloudflare's DNS-over-HTTPS JSON API. Null when the check itself fails.
async function lookupMx(domain: string, fetcher: typeof fetch): Promise<LiveMx | null> {
  try {
    const res = await fetcher(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {
      headers: { accept: 'application/dns-json' },
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { Status: number; Answer?: { type: number; data: string }[] }
    const hosts = (data.Answer ?? [])
      .filter((a) => a.type === 15)
      .map((a) => a.data.split(/\s+/).pop()!.replace(/\.$/, '').toLowerCase())
      .filter(Boolean)
    return { mx: hosts.length > 0, provider: providerOf(hosts), hosts, checkedAt: new Date().toISOString() }
  } catch {
    return null
  }
}

type Env = { Variables: { workspaceId: string } }

export function createApp(store: Store, fetcher: typeof fetch = fetch) {
  const app = new Hono<Env>().basePath('/api')

  app.use(
    '*',
    bodyLimit({ maxSize: 100 * 1024, onError: (c) => c.json({ error: 'Request body is larger than 100 KB' }, 413) }),
  )

  // Reads JSON and validates it. Returns the parsed value or a 400 response.
  const parse = async <T,>(req: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; error: string }> => {
    let raw: unknown
    try {
      raw = await req.json()
    } catch {
      return { ok: false, error: 'Body must be JSON' }
    }
    const r = schema.safeParse(raw)
    return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') }
  }

  app.get('/health', (c) =>
    c.json({ ok: true, store: store.kind, founders: startupOf.size, startups: startups.length }),
  )

  app.post('/workspaces', async (c) => {
    const token = randomBytes(32).toString('base64url')
    await store.createWorkspace(hashToken(token))
    return c.json({ token }, 201)
  })

  // Every /workspace route needs the bearer token. We look it up by its hash; the token itself is never stored.
  const auth = createMiddleware<Env>(async (c, next) => {
    const m = /^Bearer\s+(\S+)$/.exec(c.req.header('authorization') ?? '')
    const id = m ? await store.findByTokenHash(hashToken(m[1])) : null
    if (!id) return c.json({ error: 'Missing or unknown workspace token' }, 401)
    c.set('workspaceId', id)
    await next()
  })
  app.use('/workspace', auth)
  app.use('/workspace/*', auth)

  app.get('/workspace', async (c) => c.json(await store.getWorkspace(c.get('workspaceId'))))

  app.put('/workspace/profile', async (c) => {
    const r = await parse(c.req.raw, profileBody)
    if (!r.ok) return c.json({ error: r.error }, 400)
    await store.putProfile(c.get('workspaceId'), r.data.profile, r.data.updatedAt ?? new Date().toISOString())
    return c.body(null, 204)
  })

  app.put('/workspace/records/:founderId', async (c) => {
    const founderId = c.req.param('founderId')
    if (!startupOf.has(founderId)) return c.json({ error: 'Unknown founder' }, 404)
    const r = await parse(c.req.raw, recordBody)
    if (!r.ok) return c.json({ error: r.error }, 400)
    if (r.data.record.founderId !== founderId) return c.json({ error: 'record.founderId does not match the URL' }, 400)
    await store.putRecord(c.get('workspaceId'), founderId, r.data.record as StoredRecord)
    return c.body(null, 204)
  })

  app.delete('/workspace/records/:founderId', async (c) => {
    await store.deleteRecord(c.get('workspaceId'), c.req.param('founderId'))
    return c.body(null, 204)
  })

  app.get('/founders/:founderId/email', async (c) => {
    const founderId = c.req.param('founderId')
    const s = startupOf.get(founderId)
    if (!s) return c.json({ error: 'Unknown founder' }, 404)
    const guess = emails.find((e) => e.founderId === founderId) ?? null
    const domain = domains.find((d) => d.startupId === s.id) ?? null
    const name = guess?.domain || domain?.domain || s.domain
    const live = name ? await lookupMx(name, fetcher) : null
    return c.json({ guess, domain, live })
  })

  app.notFound((c) => c.json({ error: 'Not found' }, 404))
  app.onError((e, c) => {
    console.error(e)
    return c.json({ error: 'Server error' }, 500)
  })

  return app
}
