import { useState } from 'react'
import emailsJson from '../data/emails.json'
import { isFollowUpDue } from '../lib/outreach'
import type { OutreachRecord } from '../lib/outreach'
import type { Match } from '../lib/match'
import type { EmailGuess, UserProfile } from '../types'
import Composer from './Composer'
import Stamp from './Stamp'
import Postmark from './Postmark'

const emails = emailsJson as EmailGuess[]

export { default as StatusBadge } from './Postmark'

function ago(iso: string, now: Date): string {
  const mins = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 1440) return `${Math.floor(mins / 60)} h ago`
  if (mins < 7 * 1440) return `${Math.floor(mins / 1440)} d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface Props {
  profile: UserProfile
  matches: Match[]
  records: Record<string, OutreachRecord>
  selectedId: string | null
  onSelect: (founderId: string) => void
  onChange: (r: OutreachRecord) => void
  onDelete: (founderId: string) => void
  onGoPeople: () => void
}

export default function OutreachStep({
  profile,
  matches,
  records,
  selectedId,
  onSelect,
  onChange,
  onDelete,
  onGoPeople,
}: Props) {
  const [now] = useState(() => new Date())

  const all = Object.values(records).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const title = <h1 className="display text-[30px] leading-[1.08] sm:text-[40px]">Your outreach</h1>
  if (all.length === 0)
    return (
      <div className="space-y-6">
        {title}
        <section className="flex flex-col items-center py-12 text-center">
          <div aria-hidden="true" className="envelope w-60 opacity-80">
            <div className="envelope-body h-32">
              <span className="envelope-flap" />
            </div>
          </div>
          <p className="mt-8 max-w-[46ch] text-balance font-serif text-[1.25rem] leading-snug">
            Nothing sent yet. Your letters land here once you draft one.
          </p>
          <button type="button" onClick={onGoPeople} className="btn btn-post mt-6">
            Go to Matches
          </button>
        </section>
      </div>
    )

  const isDue = (r: OutreachRecord) => isFollowUpDue(r, now)
  const due = all.filter(isDue)
  const out = all.filter((r) => r.status === 'sent' || r.status === 'follow-up' || r.status === 'replied').length
  const replied = all.filter((r) => r.status === 'replied').length
  const sections: { title: string; rows: OutreachRecord[]; flag?: boolean }[] = [
    { title: 'Follow-up due', rows: due, flag: true },
    { title: 'Drafts', rows: all.filter((r) => r.status === 'draft') },
    { title: 'Sent', rows: all.filter((r) => (r.status === 'sent' || r.status === 'follow-up') && !isDue(r)) },
    { title: 'Replied', rows: all.filter((r) => r.status === 'replied') },
    { title: 'Closed', rows: all.filter((r) => r.status === 'closed') },
  ].filter((x) => x.rows.length > 0)
  const current = (selectedId && records[selectedId]) || all[0]
  const match = matches.find((m) => m.founder.id === current.founderId)

  return (
    <div className="space-y-6">
      <div>
        {title}
        <p className="mt-3 font-serif text-[1.25rem] leading-snug">
          {plural(out, 'letter', 'letters')} out, {plural(replied, 'reply', 'replies')}
          {due.length > 0 && <span className="text-post-soft">, {due.length} follow-up due</span>}.
        </p>
        {out > 0 && (
          <p className="mt-1 text-[0.875rem] text-muted">{Math.round((replied / out) * 100)}% reply rate</p>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3 xl:grid-cols-[17rem_1fr]">
        <div className="space-y-6 lg:col-span-1 xl:col-span-1">
          {sections.map((sec) => (
            <section key={sec.title} aria-label={sec.title}>
              <h2 className={`mb-2 flex items-baseline gap-2 font-serif text-[1.1875rem] ${sec.flag ? 'text-post-soft' : ''}`}>
                {sec.title}
                <span className="font-sans text-[0.875rem] tabular-nums text-muted">{sec.rows.length}</span>
              </h2>
              <ul className={`panel divide-y divide-line overflow-hidden ${sec.flag ? 'border-post/50' : ''}`}>
                {sec.rows.map((r) => {
                  const m = matches.find((x) => x.founder.id === r.founderId)
                  const active = r.founderId === current.founderId
                  return (
                    <li key={r.founderId}>
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={() => onSelect(r.founderId)}
                        data-nopress
                        className={`flex w-full gap-3.5 p-3.5 text-left focus-visible:outline-offset-[-2px] ${
                          active
                            ? 'bg-raised-2 shadow-[inset_3px_0_0_var(--color-post)] [--hole:var(--color-raised-2)]'
                            : '[--hole:var(--color-raised)] hover:bg-raised-2 hover:[--hole:var(--color-raised-2)]'
                        }`}
                      >
                        <Stamp src={m?.startup.logo ?? null} name={m?.startup.name ?? r.startupId} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-serif text-[1.125rem] leading-snug">{m?.founder.name ?? r.founderId}</span>
                          <span className="block text-[0.875rem] text-muted">{m?.startup.name ?? r.startupId}</span>
                          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                            <Postmark status={r.status} sentAt={r.sentAt} />
                          </span>
                          <span className="mt-1.5 block text-[0.8125rem] text-muted">Updated {ago(r.updatedAt, now)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>

        <div className="lg:col-span-2 xl:col-span-1">
          {match && (
            <Composer
              key={current.founderId}
              record={current}
              match={match}
              profile={profile}
              guess={emails.find((e) => e.founderId === current.founderId)}
              onChange={onChange}
              onDelete={() => onDelete(current.founderId)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
