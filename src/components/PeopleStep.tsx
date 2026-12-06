import { useMemo, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import startupsJson from '../data/startups.json'
import { matchLevel, rankAll, startupCities } from '../lib/match'
import type { Match, ReasonKind } from '../lib/match'
import type { OutreachRecord } from '../lib/outreach'
import type { Lexicon, Startup, UserProfile } from '../types'
import { StatusBadge } from './OutreachStep'

const startups = startupsJson as Startup[]
const lexicon = lexiconJson as Lexicon
const industries = [...new Set(startups.flatMap((s) => (s.industry ? [s.industry] : [])))].sort()

const LEVEL_CLS = {
  Strong: 'bg-indigo-100 text-indigo-800',
  Good: 'bg-emerald-100 text-emerald-800',
  Some: 'bg-amber-100 text-amber-800',
  Low: 'bg-slate-100 text-slate-700',
}

const KIND_CLS: Record<ReasonKind, string> = {
  school: 'bg-indigo-50 text-indigo-700',
  company: 'bg-violet-50 text-violet-700',
  interest: 'bg-emerald-50 text-emerald-700',
  skill: 'bg-sky-50 text-sky-700',
  role: 'bg-amber-50 text-amber-800',
  city: 'bg-rose-50 text-rose-700',
  hiring: 'bg-slate-100 text-slate-700',
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

interface Props {
  profile: UserProfile
  records: Record<string, OutreachRecord>
  onOpen: (founderId: string) => void
}

const fieldCls =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600'

export default function PeopleStep({ profile, records, onOpen }: Props) {
  const [query, setQuery] = useState('')
  const [industry, setIndustry] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const [sort, setSort] = useState<'match' | 'company'>('match')

  const all = useMemo(() => rankAll(profile, startups, lexicon), [profile])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = all.filter(({ startup: s, founder: f }) => {
      if (industry && s.industry !== industry) return false
      if (openOnly && !s.hiring) return false
      if (!q) return true
      return [f.name, s.name, f.title, s.oneLiner].some((t) => t?.toLowerCase().includes(q))
    })
    return sort === 'company'
      ? [...rows].sort(
          (a, b) =>
            a.startup.name.localeCompare(b.startup.name) || a.founder.name.localeCompare(b.founder.name),
        )
      : rows
  }, [all, query, industry, openOnly, sort])

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        {all.length} founders at {startups.length} startups, ranked by what you have in common.
      </p>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="min-w-48 flex-1">
          <span className="sr-only">Search founders and startups</span>
          <input
            type="search"
            value={query}
            placeholder="Search founder, startup, title"
            onChange={(e) => setQuery(e.target.value)}
            className={`${fieldCls} w-full`}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Industry
          <select value={industry} onChange={(e) => setIndustry(e.target.value)} className={fieldCls}>
            <option value="">All</option>
            {industries.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Sort
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'match' | 'company')}
            className={fieldCls}
          >
            <option value="match">Best match</option>
            <option value="company">Company A to Z</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
            className="size-4 accent-indigo-600"
          />
          Has an open role
        </label>
      </div>

      {shown.length === 0 ? (
        <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          No founders match these filters. Clear the search or filters to see everyone.
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((m) => (
            <Card key={m.founder.id} m={m} record={records[m.founder.id]} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </div>
  )
}

function Card({ m, record, onOpen }: { m: Match; record: OutreachRecord | undefined; onOpen: (id: string) => void }) {
  const { startup: s, founder: f } = m
  const level = matchLevel(m.score)
  const where = startupCities(s).join(', ') || s.city || ''
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white"
        >
          {initials(f.name)}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {f.name}
            {record && <StatusBadge status={record.status} />}
          </h3>
          <p className="text-sm text-slate-600">
            {[f.title, s.name].filter(Boolean).join(' at ')}
            {where && ` · ${where}`}
            {s.batch && ` · ${s.batch}`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-lg font-semibold tabular-nums text-slate-900">{m.score}</div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL_CLS[level]}`}>{level}</span>
        </div>
      </div>

      {m.reasons.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Why you match">
          {m.reasons.slice(0, 4).map((r) => (
            <li key={r.kind + r.label} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${KIND_CLS[r.kind]}`}>
              {r.label}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-slate-600">{s.oneLiner}</p>
        <button
          type="button"
          onClick={() => onOpen(f.id)}
          aria-label={`View profile of ${f.name}`}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          View profile
        </button>
      </div>
    </li>
  )
}
