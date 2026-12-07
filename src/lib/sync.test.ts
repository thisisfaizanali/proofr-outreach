import { describe, expect, it } from 'vitest'
import type { OutreachRecord } from './outreach'
import { emptyProfile } from './store'
import { mergeWorkspace } from './sync'

const T1 = '2026-12-01T10:00:00.000Z'
const T2 = '2026-12-02T10:00:00.000Z'

const rec = (founderId: string, updatedAt: string, subject = 'Hi'): OutreachRecord => ({
  founderId,
  startupId: 's',
  subject,
  body: 'b',
  facts: [],
  status: 'draft',
  notes: '',
  createdAt: T1,
  updatedAt,
  sentAt: null,
  history: [],
})

const mine = { ...emptyProfile, name: 'Local' }
const theirs = { ...emptyProfile, name: 'Remote' }

describe('mergeWorkspace', () => {
  it('takes the cloud profile when this device never saved one', () => {
    const m = mergeWorkspace({ profile: null, profileAt: null, records: {} }, { profile: theirs, profileAt: T1, records: {} })
    expect(m).toMatchObject({ profile: theirs, profileAt: T1, tookRemoteProfile: true, pushProfile: false })
  })

  it('keeps the newer local profile and pushes it', () => {
    const m = mergeWorkspace({ profile: mine, profileAt: T2, records: {} }, { profile: theirs, profileAt: T1, records: {} })
    expect(m).toMatchObject({ profile: mine, tookRemoteProfile: false, pushProfile: true })
  })

  it('takes the newer cloud profile over an older local one', () => {
    const m = mergeWorkspace({ profile: mine, profileAt: T1, records: {} }, { profile: theirs, profileAt: T2, records: {} })
    expect(m).toMatchObject({ profile: theirs, profileAt: T2, tookRemoteProfile: true, pushProfile: false })
  })

  it('pushes a local profile when the cloud has none, and does nothing when timestamps match', () => {
    expect(mergeWorkspace({ profile: mine, profileAt: null, records: {} }, { profile: null, profileAt: null, records: {} }).pushProfile).toBe(true)
    const same = mergeWorkspace({ profile: mine, profileAt: T1, records: {} }, { profile: theirs, profileAt: T1, records: {} })
    expect(same).toMatchObject({ profile: mine, tookRemoteProfile: false, pushProfile: false })
  })

  it('never pushes an empty device with no profile', () => {
    const m = mergeWorkspace({ profile: null, profileAt: null, records: {} }, { profile: null, profileAt: null, records: {} })
    expect(m).toMatchObject({ profile: null, pushProfile: false, pushRecords: [] })
  })

  it('keeps the newer record per founder and pushes local-only or newer ones', () => {
    const m = mergeWorkspace(
      { profile: null, profileAt: null, records: { a: rec('a', T2, 'local a'), b: rec('b', T1, 'local b'), c: rec('c', T1) } },
      { profile: null, profileAt: null, records: { a: rec('a', T1, 'cloud a'), b: rec('b', T2, 'cloud b'), d: rec('d', T1) } },
    )
    expect(m.records.a.subject).toBe('local a')
    expect(m.records.b.subject).toBe('cloud b')
    expect(Object.keys(m.records).sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(m.pushRecords.sort()).toEqual(['a', 'c'])
  })

  it('does not push a record that is the same on both sides', () => {
    const m = mergeWorkspace({ profile: null, profileAt: null, records: { a: rec('a', T1) } }, { profile: null, profileAt: null, records: { a: rec('a', T1) } })
    expect(m.pushRecords).toEqual([])
  })
})
