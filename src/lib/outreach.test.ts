import { describe, expect, it } from 'vitest'
import type { Match } from './match'
import { gmailUrl, isFollowUpDue, mailtoUrl, newRecord, STATUS_LABELS, withStatus } from './outreach'

const m = {
  startup: { id: 'acme', name: 'Acme' },
  founder: { id: 'f1', name: 'Asha Rao' },
  score: 0,
  reasons: [],
} as unknown as Match

const t0 = new Date('2026-12-01T10:00:00Z')
const days = (n: number) => new Date(t0.getTime() + n * 86_400_000)
const base = newRecord(m, { subject: 'S', body: 'B', facts: ['F'] }, t0)

describe('records', () => {
  it('starts as a draft with one history entry', () => {
    expect(base).toMatchObject({ founderId: 'f1', startupId: 'acme', status: 'draft', sentAt: null, notes: '' })
    expect(base.history).toEqual([{ status: 'draft', at: t0.toISOString() }])
  })

  it('sets sentAt once and grows history', () => {
    const sent = withStatus(base, 'sent', days(1))
    const replied = withStatus(sent, 'replied', days(2))
    const again = withStatus(replied, 'sent', days(3))
    expect(sent.sentAt).toBe(days(1).toISOString())
    expect(again.sentAt).toBe(days(1).toISOString())
    expect(again.updatedAt).toBe(days(3).toISOString())
    expect(again.history.map((h) => h.status)).toEqual(['draft', 'sent', 'replied', 'sent'])
    expect(base.history).toHaveLength(1)
  })

  it('has a label for every status', () => {
    expect(Object.values(STATUS_LABELS)).toEqual(['Draft', 'Sent', 'Replied', 'Follow-up', 'Closed'])
  })
})

describe('isFollowUpDue', () => {
  const sent = withStatus(base, 'sent', t0)
  it('is not due at 4 days and is due at 6', () => {
    expect(isFollowUpDue(sent, days(4))).toBe(false)
    expect(isFollowUpDue(sent, days(6))).toBe(true)
  })
  it('only applies to sent', () => {
    expect(isFollowUpDue(withStatus(sent, 'replied', days(5)), days(6))).toBe(false)
    expect(isFollowUpDue(base, days(6))).toBe(false)
  })
})

describe('mail links', () => {
  const body = 'Hi A,\n\nR&D at Acme?\nThanks'
  it('encodes spaces, newlines and ampersands for Gmail', () => {
    const u = gmailUrl('me@example.com', 'Hello there & hi', body)
    expect(u).toBe(
      'https://mail.google.com/mail/?view=cm&fs=1&to=me%40example.com&su=Hello%20there%20%26%20hi&body=Hi%20A%2C%0A%0AR%26D%20at%20Acme%3F%0AThanks',
    )
  })
  it('uses CRLF in mailto bodies', () => {
    const u = mailtoUrl('me@example.com', 'Hello there & hi', body)
    expect(u).toBe(
      'mailto:me@example.com?subject=Hello%20there%20%26%20hi&body=Hi%20A%2C%0D%0A%0D%0AR%26D%20at%20Acme%3F%0D%0AThanks',
    )
  })
})
