import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { UserProfile } from '../types'
import type { OutreachRecord } from './outreach'

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error'
export const TOKEN_KEY = 'proofr.workspace.v1'
export const PROFILE_AT_KEY = 'proofr.profile.updatedAt'

type Records = Record<string, OutreachRecord>

export interface Side {
  profile: UserProfile | null
  profileAt: string | null
  records: Records
}

export interface Merged extends Side {
  tookRemoteProfile: boolean
  pushProfile: boolean
  pushRecords: string[]
}

const later = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a) && (!b || Date.parse(a!) > Date.parse(b))

// Offline-first merge: the newer profile wins, and per founder the newer record wins.
// Whatever local copy is newer than (or missing from) the cloud gets pushed back.
export function mergeWorkspace(local: Side, remote: Side): Merged {
  const takeRemote = Boolean(remote.profile) && later(remote.profileAt, local.profileAt ?? null)
  const pushProfile = !takeRemote && Boolean(local.profile) && (!remote.profile || later(local.profileAt, remote.profileAt))

  const records: Records = {}
  const pushRecords: string[] = []
  for (const id of new Set([...Object.keys(local.records), ...Object.keys(remote.records)])) {
    const l = local.records[id]
    const r = remote.records[id]
    if (l && (!r || later(l.updatedAt, r.updatedAt))) {
      records[id] = l
      pushRecords.push(id)
    } else {
      records[id] = r
    }
  }

  return {
    profile: takeRemote ? remote.profile : local.profile,
    profileAt: takeRemote ? remote.profileAt : local.profileAt,
    records,
    tookRemoteProfile: takeRemote,
    pushProfile,
    pushRecords,
  }
}

class ApiError extends Error {
  status: number
  constructor(status: number) {
    super(`API answered ${status}`)
    this.status = status
  }
}

async function api<T>(path: string, init: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (init.body !== undefined) headers['content-type'] = 'application/json'
  if (init.token) headers.authorization = `Bearer ${init.token}`
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  if (!res.ok) throw new ApiError(res.status)
  return (res.status === 204 ? null : await res.json()) as T
}

export interface LiveEmail {
  live: { mx: boolean; provider: 'google' | 'microsoft' | 'zoho' | 'other' | null; hosts: string[]; checkedAt: string } | null
}

export const recheckEmail = (founderId: string) => api<LiveEmail>(`/founders/${encodeURIComponent(founderId)}/email`)

const hasLocalData = () => {
  try {
    const profile = JSON.parse(localStorage.getItem('proofr.profile.v1') ?? 'null') as UserProfile | null
    const records = JSON.parse(localStorage.getItem('proofr.outreach.v1') ?? '{}') as Records
    return Boolean(profile && !isEmpty(profile)) || Object.keys(records).length > 0
  } catch {
    return false
  }
}

// A "#ws=<token>" link opens that workspace on this device; the hash is removed right away.
// Read once per page load: StrictMode runs state initializers twice, and the first call clears the hash.
let boot: ReturnType<typeof readToken> | undefined
const readBoot = () => (boot ??= readToken())

// A link can come from anyone, so switching away from data already in this browser needs a yes,
// and an imported workspace is only read on first load: local data is never pushed into it then.
function readToken(): { token: string | null; imported: boolean } {
  const m = /^#ws=([A-Za-z0-9_-]{20,})$/.exec(location.hash)
  let stored: string | null = null
  try {
    stored = localStorage.getItem(TOKEN_KEY)
  } catch {
    // storage blocked
  }
  if (!m) return { token: stored, imported: false }
  history.replaceState(null, '', location.pathname + location.search)
  if (m[1] === stored) return { token: stored, imported: false }
  if (
    hasLocalData() &&
    !window.confirm('Open the workspace from this link? It replaces the profile and drafts saved in this browser.')
  )
    return { token: stored, imported: false }
  store(TOKEN_KEY, m[1])
  return { token: m[1], imported: true }
}

const store = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // storage blocked: sync still works for this session
  }
}

const isEmpty = (p: UserProfile) => Object.values(p).every((v) => (Array.isArray(v) ? v.length === 0 : v === ''))

const DEBOUNCE = 800
const RETRIES = 3

// Keeps the profile and outreach records in the cloud workspace while localStorage stays the source
// the app reads from. Without a reachable API it reports 'local' and the app works as before.
export function useCloudSync(
  profile: UserProfile,
  setProfile: Dispatch<SetStateAction<UserProfile>>,
  records: Records,
  setRecords: Dispatch<SetStateAction<Records>>,
) {
  const [boot] = useState(readBoot)
  const [token, setToken] = useState(boot.token)
  const [status, setStatus] = useState<SyncStatus>(token ? 'syncing' : 'local')
  // Bumps when a profile from the cloud replaces the local one, so forms can re-read it.
  const [version, setVersion] = useState(0)

  const latest = useRef({ profile, records, token })
  useEffect(() => {
    latest.current.profile = profile
    latest.current.records = records
  }, [profile, records])
  const seen = useRef({ profile, records })
  const profileAt = useRef<string | null>(null)
  const pending = useRef({ profile: false, records: new Set<string>(), deleted: new Set<string>() })
  const timer = useRef<number | undefined>(undefined)
  const attempts = useRef(0)
  const busy = useRef(false)
  const ready = useRef(false)
  const started = useRef(false)

  const schedule = (ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), ms)
  }

  const fail = (e: unknown, retry: () => void) => {
    if (e instanceof ApiError && e.status === 401) {
      // The token no longer opens a workspace: forget it, a new one is made on the next save.
      store(TOKEN_KEY, null)
      latest.current.token = null
      setToken(null)
    }
    attempts.current += 1
    if (attempts.current <= RETRIES) {
      setStatus('error')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(retry, 1000 * 2 ** (attempts.current - 1))
    } else {
      attempts.current = 0
      setStatus('local')
    }
  }

  async function flush() {
    const p = pending.current
    if (!p.profile && !p.records.size && !p.deleted.size) return
    if (busy.current) return schedule(DEBOUNCE)
    busy.current = true
    const job = { profile: p.profile, records: [...p.records], deleted: [...p.deleted] }
    pending.current = { profile: false, records: new Set(), deleted: new Set() }
    setStatus('syncing')
    try {
      let t = latest.current.token
      if (!t) {
        t = (await api<{ token: string }>('/workspaces', { method: 'POST' })).token
        store(TOKEN_KEY, t)
        latest.current.token = t
        setToken(t)
        // A new workspace starts empty, so it gets the whole local state.
        job.profile = !isEmpty(latest.current.profile)
        job.records = Object.keys(latest.current.records)
      }
      if (job.profile)
        await api('/workspace/profile', {
          method: 'PUT',
          token: t,
          body: { profile: latest.current.profile, updatedAt: profileAt.current ?? new Date().toISOString() },
        })
      for (const id of job.records) {
        const record = latest.current.records[id]
        if (record) await api(`/workspace/records/${encodeURIComponent(id)}`, { method: 'PUT', token: t, body: { record } })
      }
      for (const id of job.deleted)
        await api(`/workspace/records/${encodeURIComponent(id)}`, { method: 'DELETE', token: t })
      attempts.current = 0
      setStatus('synced')
    } catch (e) {
      const q = pending.current
      q.profile ||= job.profile
      job.records.forEach((id) => q.records.add(id))
      job.deleted.forEach((id) => q.deleted.add(id))
      fail(e, () => void flush())
    } finally {
      busy.current = false
    }
  }

  // First load: pull the workspace, merge, push back what is newer here.
  useEffect(() => {
    if (started.current) return
    started.current = true
    try {
      profileAt.current = localStorage.getItem(PROFILE_AT_KEY)
    } catch {
      profileAt.current = null
    }

    const load = async () => {
      const t = latest.current.token
      if (!t) {
        ready.current = true
        return
      }
      setStatus('syncing')
      try {
        const remote = await api<{ profile: UserProfile | null; records: Records; updatedAt: string | null }>('/workspace', { token: t })
        const local = latest.current
        const m = mergeWorkspace(
          boot.imported
            ? { profile: null, profileAt: null, records: {} }
            : {
                profile: profileAt.current || !isEmpty(local.profile) ? local.profile : null,
                profileAt: profileAt.current,
                records: local.records,
              },
          { profile: remote.profile, profileAt: remote.updatedAt, records: remote.records },
        )
        if (m.tookRemoteProfile && m.profile) {
          profileAt.current = m.profileAt
          store(PROFILE_AT_KEY, m.profileAt)
          seen.current.profile = m.profile
          setProfile(m.profile)
          setVersion((v) => v + 1)
        }
        seen.current.records = m.records
        setRecords(m.records)
        ready.current = true
        attempts.current = 0
        pending.current.profile ||= m.pushProfile
        m.pushRecords.forEach((id) => pending.current.records.add(id))
        if (m.pushProfile || m.pushRecords.length) void flush()
        else setStatus('synced')
      } catch (e) {
        // Keep working locally while we retry; changes made meanwhile are queued as usual.
        ready.current = true
        fail(e, () => void load())
      }
    }
    void load()
  }, [boot, setProfile, setRecords])

  // Local changes: note what changed, then push after a quiet moment.
  useEffect(() => {
    if (!ready.current) return
    const before = seen.current
    seen.current = { profile, records }
    const p = pending.current
    if (profile !== before.profile) {
      profileAt.current = new Date().toISOString()
      store(PROFILE_AT_KEY, profileAt.current)
      p.profile = true
    }
    for (const id of Object.keys(records))
      if (records[id] !== before.records[id]) {
        p.records.add(id)
        p.deleted.delete(id)
      }
    for (const id of Object.keys(before.records))
      if (!(id in records)) {
        p.deleted.add(id)
        p.records.delete(id)
      }
    if (p.profile || p.records.size || p.deleted.size) {
      attempts.current = 0
      schedule(DEBOUNCE)
    }
  }, [profile, records])

  return { status, token, version }
}
