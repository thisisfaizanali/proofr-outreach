import { useState } from 'react'
import emailsJson from '../data/emails.json'
import { isFollowUpDue, STATUS_LABELS } from '../lib/outreach'
import type { OutreachRecord, OutreachStatus } from '../lib/outreach'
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

type Filter = 'all' | 'due' | OutreachStatus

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
  const [filter, setFilter] = useState<Filter>('all')
  const [now] = useState(() => new Date())

  const all = Object.values(records).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const title = <h1 className="display text-[30px] leading-[1.08] sm:text-[40px]">Your outreach</h1>
  if (all.length === 0)
    return (
      <div className="space-y-6">
        {title}
        <section className="panel p-10 text-center">
          <p className="mx-auto max-w-[44ch] text-muted">
            No drafts yet. Open a founder in Matches and click Draft email.
          </p>
          <button type="button" onClick={onGoPeople} className="btn btn-post mt-6">
            Go to Matches
          </button>
        </section>
      </div>
    )

  const due = all.filter((r) => isFollowUpDue(r, now))
  const shown = filter === 'all' ? all : filter === 'due' ? due : all.filter((r) => r.status === filter)
  const pills: { id: Filter; label: string; n: number }[] = [
    { id: 'all', label: 'All', n: all.length },
    ...(Object.keys(STATUS_LABELS) as OutreachStatus[]).map((s) => ({
      id: s,
      label: STATUS_LABELS[s],
      n: all.filter((r) => r.status === s).length,
    })),
    { id: 'due', label: 'Follow-up due', n: due.length },
  ]
  const current = (selectedId && records[selectedId]) || shown[0] || all[0]
  const match = matches.find((m) => m.founder.id === current.founderId)

  return (
    <div className="space-y-6">
      {title}
      <div
        role="group"
        aria-label="Filter by status"
        className="panel flex gap-1 overflow-x-auto p-1 md:w-fit md:flex-wrap"
      >
        {pills.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={filter === p.id}
            onClick={() => setFilter(p.id)}
            className={`shrink-0 whitespace-nowrap rounded-[7px] px-3 py-1.5 font-medium ${
              filter === p.id ? 'bg-raised-2 text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'text-muted hover:text-fg'
            }`}
          >
            {p.label}{' '}
            <span className={`tabular-nums ${filter === p.id ? 'text-post-soft' : 'text-muted'}`}>{p.n}</span>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3 xl:grid-cols-[17rem_1fr]">
        <ul className="panel divide-y divide-line overflow-hidden lg:col-span-1 xl:col-span-1" aria-label="Drafts">
          {shown.length === 0 && <li className="p-4 text-muted">Nothing with this status.</li>}
          {shown.map((r) => {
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
                      {isFollowUpDue(r, now) && (
                        <span className="rounded-full bg-gold/12 px-2.5 py-0.5 text-[0.8125rem] font-medium text-gold">
                          Follow-up due
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 block text-[0.8125rem] text-muted">Updated {ago(r.updatedAt, now)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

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
