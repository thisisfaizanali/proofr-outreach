import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { MemoryStore } from './store.js'

const FOUNDER = 'adalat-ai--utkarsh-saxena'
const AT = '2026-12-07T10:00:00.000Z'

const profile = {
  name: 'Aarav Mehta',
  email: 'aarav@example.com',
  headline: 'Engineer',
  education: ['IIT Delhi'],
  companies: ['Swiggy'],
  skills: ['React'],
  interests: ['AI'],
  roles: ['Engineering'],
  cities: ['Bengaluru'],
  pitch: 'I built a payments tool.',
  cvText: 'CV',
}

const record = (founderId = FOUNDER) => ({
  founderId,
  startupId: 'adalat-ai',
  subject: 'Hello',
  body: 'Hi there',
  facts: ['You both like AI.'],
  status: 'draft',
  notes: '',
  createdAt: AT,
  updatedAt: AT,
  sentAt: null,
  history: [{ status: 'draft', at: AT }],
})

const mxAnswer = {
  Status: 0,
  Answer: [
    { type: 15, data: '1 aspmx.l.google.com.' },
    { type: 15, data: '5 alt1.aspmx.l.google.com.' },
  ],
}

function setup(fetcher?: typeof fetch) {
  const app = createApp(new MemoryStore(), fetcher)
  const call = (path: string, init: RequestInit & { token?: string; json?: unknown } = {}) => {
    const headers = new Headers(init.headers)
    if (init.token) headers.set('authorization', `Bearer ${init.token}`)
    if (init.json !== undefined) headers.set('content-type', 'application/json')
    return app.request(`/api${path}`, {
      ...init,
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    })
  }
  const token = async () => ((await (await call('/workspaces', { method: 'POST' })).json()) as { token: string }).token
  return { call, token }
}

describe('api', () => {
  it('reports health with the dataset size', async () => {
    const { call } = setup()
    const res = await call('/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, store: 'memory', founders: 78, startups: 38 })
  })

  it('creates a workspace and returns a 43 character token once', async () => {
    const { call } = setup()
    const res = await call('/workspaces', { method: 'POST' })
    expect(res.status).toBe(201)
    const { token } = (await res.json()) as { token: string }
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('rejects workspace calls without a token or with an unknown one', async () => {
    const { call } = setup()
    expect((await call('/workspace')).status).toBe(401)
    expect((await call('/workspace', { token: 'nope' })).status).toBe(401)
    expect((await call('/workspace/profile', { method: 'PUT', token: 'nope', json: { profile } })).status).toBe(401)
    expect(await (await call('/workspace')).json()).toHaveProperty('error')
  })

  it('round-trips the profile and strips unknown keys', async () => {
    const { call, token } = setup()
    const t = await token()
    expect(await (await call('/workspace', { token: t })).json()).toEqual({ profile: null, records: {}, updatedAt: null })
    const put = await call('/workspace/profile', { method: 'PUT', token: t, json: { profile: { ...profile, extra: 1 }, updatedAt: AT } })
    expect(put.status).toBe(204)
    const got = (await (await call('/workspace', { token: t })).json()) as { profile: unknown; updatedAt: string }
    expect(got.profile).toEqual(profile)
    expect(got.updatedAt).toBe(AT)
  })

  it('rejects an invalid profile with 400', async () => {
    const { call, token } = setup()
    const t = await token()
    const long = await call('/workspace/profile', { method: 'PUT', token: t, json: { profile: { ...profile, pitch: 'x'.repeat(281) } } })
    expect(long.status).toBe(400)
    expect(((await long.json()) as { error: string }).error).toContain('pitch')
    const wrong = await call('/workspace/profile', { method: 'PUT', token: t, json: { profile: { ...profile, skills: 'React' } } })
    expect(wrong.status).toBe(400)
    const notJson = await call('/workspace/profile', { method: 'PUT', token: t, body: '{', headers: { 'content-type': 'application/json' } })
    expect(notJson.status).toBe(400)
  })

  it('puts, reads and deletes a record', async () => {
    const { call, token } = setup()
    const t = await token()
    expect((await call(`/workspace/records/${FOUNDER}`, { method: 'PUT', token: t, json: { record: record() } })).status).toBe(204)
    const got = (await (await call('/workspace', { token: t })).json()) as { records: Record<string, unknown> }
    expect(got.records[FOUNDER]).toEqual(record())
    expect((await call(`/workspace/records/${FOUNDER}`, { method: 'DELETE', token: t })).status).toBe(204)
    const after = (await (await call('/workspace', { token: t })).json()) as { records: Record<string, unknown> }
    expect(after.records).toEqual({})
  })

  it('returns 404 for an unknown founder and 400 for a founderId mismatch', async () => {
    const { call, token } = setup()
    const t = await token()
    expect((await call('/workspace/records/nobody', { method: 'PUT', token: t, json: { record: record('nobody') } })).status).toBe(404)
    expect((await call(`/workspace/records/${FOUNDER}`, { method: 'PUT', token: t, json: { record: record('aiprise--someone') } })).status).toBe(400)
    expect((await call(`/workspace/records/${FOUNDER}`, { method: 'PUT', token: t, json: { record: { ...record(), status: 'won' } } })).status).toBe(400)
  })

  it('refuses bodies over 100 KB with 413', async () => {
    const { call, token } = setup()
    const t = await token()
    const res = await call('/workspace/profile', { method: 'PUT', token: t, json: { profile: { ...profile, cvText: 'x'.repeat(110_000) } } })
    expect(res.status).toBe(413)
  })

  it('returns the email guess with a live MX check', async () => {
    const urls: string[] = []
    const ok = (async (url: string) => {
      urls.push(url)
      return new Response(JSON.stringify(mxAnswer), { headers: { 'content-type': 'application/dns-json' } })
    }) as typeof fetch
    const { call } = setup(ok)
    const res = await call(`/founders/${FOUNDER}/email`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { guess: { founderId: string }; domain: { domain: string }; live: { mx: boolean; provider: string; hosts: string[] } }
    expect(body.guess.founderId).toBe(FOUNDER)
    expect(body.domain.domain).toBe('adalat.ai')
    expect(body.live).toMatchObject({ mx: true, provider: 'google', hosts: ['aspmx.l.google.com', 'alt1.aspmx.l.google.com'] })
    expect(urls[0]).toContain('name=adalat.ai&type=MX')
  })

  it('returns live null when the DNS check fails, and 404 for an unknown founder', async () => {
    const down = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    const { call } = setup(down)
    const res = await call(`/founders/${FOUNDER}/email`)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { live: unknown }).live).toBeNull()
    expect((await call('/founders/nobody/email')).status).toBe(404)
  })
})
