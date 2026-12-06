import { useState } from 'react'
import emailsJson from '../data/emails.json'
import { isFollowUpDue, STATUS_LABELS } from '../lib/outreach'
import type { OutreachRecord, OutreachStatus } from '../lib/outreach'
import type { Match } from '../lib/match'
import type { EmailGuess, UserProfile } from '../types'
import Composer from './Composer'

const emails = emailsJson as EmailGuess[]

const STATUS_CLS: Record<OutreachStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  sent: 'bg-indigo-100 text-indigo-800',
  replied: 'bg-emerald-100 text-emerald-800',
  'follow-up': 'bg-amber-100 text-amber-800',
  closed: 'bg-slate-200 text-slate-600',
}

export function StatusBadge({ status }: { status: OutreachStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  )
}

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
  if (all.length === 0)
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm text-slate-600">No drafts yet. Open a founder in People and click Draft email.</p>
        <button
          type="button"
          onClick={onGoPeople}
          className="mt-4 rounded-lg border border-indigo-600 bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          Go to People
        </button>
      </section>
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
    <div className="space-y-4">
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {pills.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={filter === p.id}
            onClick={() => setFilter(p.id)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              filter === p.id
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
            }`}
          >
            {p.label} <span className="tabular-nums">{p.n}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ul className="space-y-2 lg:col-span-1" aria-label="Drafts">
          {shown.length === 0 && (
            <li className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-sm">
              Nothing with this status.
            </li>
          )}
          {shown.map((r) => {
            const m = matches.find((x) => x.founder.id === r.founderId)
            const active = r.founderId === current.founderId
            return (
              <li key={r.founderId}>
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => onSelect(r.founderId)}
                  className={`w-full rounded-2xl border bg-white p-3 text-left shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    active ? 'border-indigo-600 ring-1 ring-indigo-600' : 'border-slate-200 hover:border-indigo-400'
                  }`}
                >
                  <span className="block font-semibold text-slate-900">{m?.founder.name ?? r.founderId}</span>
                  <span className="block text-sm text-slate-600">{m?.startup.name ?? r.startupId}</span>
                  <span className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    {isFollowUpDue(r, now) && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Follow-up due
                      </span>
                    )}
                    <span className="text-xs text-slate-500">Updated {ago(r.updatedAt, now)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <div className="lg:col-span-2">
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
