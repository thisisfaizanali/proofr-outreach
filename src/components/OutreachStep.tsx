import { useState } from 'react'
import emailsJson from '../data/emails.json'
import { isFollowUpDue, STATUS_LABELS } from '../lib/outreach'
import type { OutreachRecord, OutreachStatus } from '../lib/outreach'
import type { Match } from '../lib/match'
import type { EmailGuess, UserProfile } from '../types'
import Composer from './Composer'
import Logo from './Logo'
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
  const title = <h1 className="text-[2rem] font-extrabold leading-[1.1]">Your outreach</h1>
  if (all.length === 0)
    return (
      <div className="space-y-6">
        {title}
        <section className="rounded-panel border border-rule bg-sheet p-10 text-center">
          <p className="mx-auto max-w-[44ch] text-graphite">
            No drafts yet. Open a founder in People and click Draft email.
          </p>
          <button
            type="button"
            onClick={onGoPeople}
            className="mt-5 rounded-chip bg-post px-5 py-2.5 font-semibold text-white hover:bg-post-dark"
          >
            Go to People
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
        className="flex gap-1 overflow-x-auto rounded-panel border border-rule bg-sheet p-1 md:flex-wrap"
      >
        {pills.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={filter === p.id}
            onClick={() => setFilter(p.id)}
            className={`shrink-0 whitespace-nowrap rounded-chip px-3 py-1.5 font-medium ${
              filter === p.id ? 'bg-ink text-sheet' : 'hover:bg-paper'
            }`}
          >
            {p.label}{' '}
            <span className={`tabular-nums ${filter === p.id ? 'text-sheet/75' : 'text-graphite'}`}>{p.n}</span>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3 xl:grid-cols-[19rem_1fr]">
        <ul
          className="divide-y divide-rule overflow-hidden rounded-panel border border-rule bg-sheet lg:col-span-1 xl:col-span-1"
          aria-label="Drafts"
        >
          {shown.length === 0 && <li className="p-4 text-graphite">Nothing with this status.</li>}
          {shown.map((r) => {
            const m = matches.find((x) => x.founder.id === r.founderId)
            const active = r.founderId === current.founderId
            return (
              <li key={r.founderId}>
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => onSelect(r.founderId)}
                  className={`flex w-full gap-3 p-3 text-left hover:bg-paper focus-visible:outline-offset-[-2px] ${
                    active ? 'bg-paper shadow-[inset_3px_0_0_var(--color-post)]' : ''
                  }`}
                >
                  <Logo src={m?.startup.logo ?? null} name={m?.startup.name ?? r.startupId} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{m?.founder.name ?? r.founderId}</span>
                    <span className="block text-graphite">{m?.startup.name ?? r.startupId}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <Postmark status={r.status} sentAt={r.sentAt} />
                      {isFollowUpDue(r, now) && (
                        <span className="rounded-chip bg-amber/10 px-2 py-0.5 text-[0.8125rem] font-medium text-amber">
                          Follow-up due
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-[0.8125rem] text-graphite">Updated {ago(r.updatedAt, now)}</span>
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
