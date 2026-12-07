import { useMemo, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import startupsJson from '../data/startups.json'
import { matchLevel, rankAll, startupCities } from '../lib/match'
import type { Match, ReasonKind } from '../lib/match'
import type { OutreachRecord } from '../lib/outreach'
import type { Lexicon, Startup, UserProfile } from '../types'
import Stamp from './Stamp'
import Postmark from './Postmark'

const startups = startupsJson as Startup[]
const lexicon = lexiconJson as Lexicon
const industries = [...new Set(startups.flatMap((s) => (s.industry ? [s.industry] : [])))].sort()

const LEVEL_BARS = { Strong: 4, Good: 3, Some: 2, Low: 1 }

const NEUTRAL = 'border border-rule bg-paper text-graphite'
const KIND_CLS: Record<ReasonKind, string> = {
  school: 'bg-post-tint text-post',
  company: 'bg-post-tint text-post',
  skill: 'bg-airmail-tint text-airmail',
  role: 'bg-airmail-tint text-airmail',
  interest: NEUTRAL,
  city: NEUTRAL,
  hiring: NEUTRAL,
}

interface Props {
  profile: UserProfile
  records: Record<string, OutreachRecord>
  onOpen: (founderId: string) => void
}

const fieldCls =
  'rounded-chip border border-rule bg-sheet px-3 py-2 text-[0.9375rem] hover:border-graphite/60'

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
    <div className="space-y-6">
      <div>
        <h1 className="text-[2rem] font-extrabold leading-[1.1]">Founders you share something with</h1>
        <p className="mt-2 text-graphite">
          {all.length} founders at {startups.length} startups, ranked by what you have in common.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-panel border border-rule bg-sheet p-3 sm:p-4">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Search founders and startups</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-graphite"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <circle cx="8.5" cy="8.5" r="5.5" />
            <path d="m13 13 4 4" />
          </svg>
          <input
            type="search"
            value={query}
            placeholder="Search founder, startup, title"
            onChange={(e) => setQuery(e.target.value)}
            className={`${fieldCls} w-full pl-9`}
          />
        </label>
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-graphite sm:flex-none sm:flex-row sm:items-center sm:gap-2">
          Industry
          <select value={industry} onChange={(e) => setIndustry(e.target.value)} className={`${fieldCls} w-full text-ink sm:w-auto`}>
            <option value="">All</option>
            {industries.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-graphite sm:flex-none sm:flex-row sm:items-center sm:gap-2">
          Sort
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'match' | 'company')}
            className={`${fieldCls} w-full text-ink sm:w-auto`}
          >
            <option value="match">Best match</option>
            <option value="company">Company A to Z</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
            className="size-4 accent-post"
          />
          Has an open role
        </label>
      </div>

      {shown.length === 0 ? (
        <p role="status" className="rounded-panel border border-rule bg-sheet p-10 text-center text-graphite">
          No founders match these filters. Clear the search or filters to see everyone.
        </p>
      ) : (
        <ul className="divide-y divide-rule overflow-hidden rounded-panel border border-rule bg-sheet">
          {shown.map((m) => (
            <Row key={m.founder.id} m={m} record={records[m.founder.id]} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </div>
  )
}

function Meter({ level }: { level: keyof typeof LEVEL_BARS }) {
  const on = LEVEL_BARS[level]
  const fill = level === 'Strong' || level === 'Good' ? 'bg-post' : 'bg-ink'
  return (
    <span aria-hidden="true" className="flex h-4 items-end gap-0.5">
      {[6, 9, 12, 16].map((h, i) => (
        <span key={h} style={{ height: h }} className={`w-1 rounded-[1px] ${i < on ? fill : 'bg-rule'}`} />
      ))}
    </span>
  )
}

function Row({ m, record, onOpen }: { m: Match; record: OutreachRecord | undefined; onOpen: (id: string) => void }) {
  const { startup: s, founder: f } = m
  const level = matchLevel(m.score)
  const where = startupCities(s).join(', ') || s.city || ''
  return (
    <li className="relative flex gap-3 p-4 hover:bg-paper sm:gap-4 sm:p-5">
      <Stamp src={s.logo} name={s.name} size="sm" />
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold leading-snug">
          {f.name}
          {f.title && <span className="font-normal text-graphite">, {f.title}</span>}
        </h2>
        <p className="text-graphite">{[s.name, where].filter(Boolean).join(', ')}</p>
        {m.reasons.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Why you match">
            {m.reasons.slice(0, 4).map((r) => (
              <li key={r.kind + r.label} className={`rounded-chip px-2 py-0.5 text-[0.8125rem] font-medium ${KIND_CLS[r.kind]}`}>
                {r.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
        <Meter level={level} />
        <span className="text-[0.8125rem] text-graphite">
          {level} <span className="tabular-nums">{m.score}</span>
        </span>
        {record && (
          <span className="mt-1.5 pr-1">
            <Postmark status={record.status} sentAt={record.sentAt} />
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => onOpen(f.id)}
        aria-label={`View profile of ${f.name}`}
        className="absolute inset-0 focus-visible:outline-offset-[-2px]"
      />
    </li>
  )
}
