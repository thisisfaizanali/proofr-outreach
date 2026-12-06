import type { Draft } from './draft'
import type { Match } from './match'

export type OutreachStatus = 'draft' | 'sent' | 'replied' | 'follow-up' | 'closed'

export const STATUS_LABELS: Record<OutreachStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  replied: 'Replied',
  'follow-up': 'Follow-up',
  closed: 'Closed',
}

export interface OutreachRecord {
  founderId: string
  startupId: string
  subject: string
  body: string
  facts: string[]
  status: OutreachStatus
  notes: string
  createdAt: string
  updatedAt: string
  sentAt: string | null
  history: { status: OutreachStatus; at: string }[]
}

export const OUTREACH_KEY = 'proofr.outreach.v1'

const FOLLOW_UP_DAYS = 5

export function newRecord(m: Match, d: Draft, now: Date): OutreachRecord {
  const at = now.toISOString()
  return {
    founderId: m.founder.id,
    startupId: m.startup.id,
    subject: d.subject,
    body: d.body,
    facts: d.facts,
    status: 'draft',
    notes: '',
    createdAt: at,
    updatedAt: at,
    sentAt: null,
    history: [{ status: 'draft', at }],
  }
}

export function withStatus(r: OutreachRecord, status: OutreachStatus, now: Date): OutreachRecord {
  const at = now.toISOString()
  return {
    ...r,
    status,
    updatedAt: at,
    sentAt: status === 'sent' && r.sentAt === null ? at : r.sentAt,
    history: [...r.history, { status, at }],
  }
}

export function isFollowUpDue(r: OutreachRecord, now: Date): boolean {
  return (
    r.status === 'sent' &&
    r.sentAt !== null &&
    now.getTime() - new Date(r.sentAt).getTime() > FOLLOW_UP_DAYS * 86_400_000
  )
}

const q = encodeURIComponent

export const gmailUrl = (to: string, subject: string, body: string) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${q(to)}&su=${q(subject)}&body=${q(body)}`

// Mail clients expect CRLF line breaks in mailto bodies.
export const mailtoUrl = (to: string, subject: string, body: string) =>
  `mailto:${to}?subject=${q(subject)}&body=${q(body.replace(/\r?\n/g, '\r\n'))}`
