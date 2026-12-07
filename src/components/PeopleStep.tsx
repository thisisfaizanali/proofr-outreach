import { useEffect, useMemo, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import startupsJson from '../data/startups.json'
import { rankAll, startupCities, threadCounts } from '../lib/match'
import type { Match } from '../lib/match'
import type { OutreachRecord } from '../lib/outreach'
import type { Lexicon, Startup, UserProfile } from '../types'
import Postmark from './Postmark'
import ScoreRing from './ScoreRing'
import Stamp from './Stamp'

const startups = startupsJson as Startup[]
const lexicon = lexiconJson as Lexicon
const industries = [...new Set(startups.flatMap((s) => (s.industry ? [s.industry] : [])))].sort()

// Rows animate in once per page load, the first three only.
let entered = false

interface Props {
  profile: UserProfile
  records: Record<string, OutreachRecord>
  onOpen: (founderId: string) => void
}

const fieldCls = 'field w-auto bg-transparent py-2 text-[0.875rem]'

export default function PeopleStep({ profile, records, onOpen }: Props) {
  const [query, setQuery] = useState('')
  const [industry, setIndustry] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const [sort, setSort] = useState<'match' | 'company'>('match')
  const [thread, setThread] = useState<string | null>(null)

  const all = useMemo(() => rankAll(profile, startups, lexicon), [profile])
  const threads = useMemo(() => threadCounts(all), [all])
  const sharing = all.filter((m) => m.score > 0).length

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = all.filter((m) => {
      const { startup: s, founder: f } = m
      if (industry && s.industry !== industry) return false
      if (openOnly && !s.hiring) return false
      if (thread && !m.reasons.some((r) => r.label === thread)) return false
      if (!q) return true
      return [f.name, s.name, f.title, s.oneLiner].some((t) => t?.toLowerCase().includes(q))
    })
    return sort === 'company'
      ? [...rows].sort(
          (a, b) =>
            a.startup.name.localeCompare(b.startup.name) || a.founder.name.localeCompare(b.founder.name),
        )
      : rows
  }, [all, query, industry, openOnly, sort, thread])

  const filtered = Boolean(thread || query.trim() || industry || openOnly)
  const clear = () => {
    setThread(null)
    setQuery('')
    setIndustry('')
    setOpenOnly(false)
  }

  const [enter] = useState(() => !entered)
  useEffect(() => {
    entered = true
  }, [])

  return (
    <div>
      <h1 className="display text-[30px] leading-[1.08] sm:text-[40px]">
        You share something with {sharing} {sharing === 1 ? 'founder' : 'founders'}.
      </h1>
      <p className="mt-2 text-muted">
        Out of {all.length} founders at {startups.length} startups. Pull a thread to see who shares it.
      </p>

      {threads.length > 0 && (
        <div role="group" aria-label="Filter by what you share" className="mt-7 flex flex-wrap gap-2">
          {threads.map((t) => {
            const on = thread === t.label
            return (
              <button
                key={t.label}
                type="button"
                aria-pressed={on}
                onClick={() => setThread(on ? null : t.label)}
                className={`inline-flex items-center gap-2 rounded-chip border px-3 py-1.5 text-[0.9375rem] ${
                  on ? 'border-post bg-post font-semibold text-ground' : 'border-line-strong text-fg hover:border-muted'
                }`}
              >
                <span aria-hidden="true" className={`h-[2px] w-3 ${on ? 'bg-ground' : 'bg-post'}`} />
                {t.label}
                <span className={`tabular-nums ${on ? 'text-ground/75' : 'text-muted'}`}>{t.count}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="mb-5 mt-5 flex flex-wrap items-center gap-x-3 gap-y-2.5 border-t border-line pt-5">
        <label className="relative min-w-56 flex-1 sm:max-w-sm">
          <span className="sr-only">Search founders and startups</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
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
            placeholder="Search founders or startups"
            onChange={(e) => setQuery(e.target.value)}
            className={`${fieldCls} w-full pl-9`}
          />
        </label>
        <select aria-label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} className={`${fieldCls} max-sm:flex-1`}>
          <option value="">All industries</option>
          {industries.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        <select
          aria-label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'match' | 'company')}
          className={`${fieldCls} max-sm:flex-1`}
        >
          <option value="match">Best match</option>
          <option value="company">Company A to Z</option>
        </select>
        <label className="flex items-center gap-2 px-1 py-2 text-[0.875rem] text-muted hover:text-fg">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
            className="size-4 accent-post"
          />
          Has an open role
        </label>
        {filtered && (
          <p role="status" className="ml-auto flex items-center gap-3 text-[0.875rem] text-muted">
            <span className="tabular-nums">
              Showing {shown.length} of {all.length}
            </span>
            <button type="button" onClick={clear} className="link text-fg">
              Clear
            </button>
          </p>
        )}
      </div>

      {shown.length === 0 ? (
        <p role="status" className="panel p-10 text-center text-muted">
          No founders match these filters. Clear the search or filters to see everyone.
        </p>
      ) : (
        <ul className="panel overflow-hidden">
          {shown.map((m, i) => (
            <Row key={m.founder.id} m={m} record={records[m.founder.id]} onOpen={onOpen} enter={enter && i < 3 ? i : null} />
          ))}
        </ul>
      )}
    </div>
  )
}

interface RowProps {
  m: Match
  record: OutreachRecord | undefined
  onOpen: (id: string) => void
  enter: number | null
}

function Row({ m, record, onOpen, enter }: RowProps) {
  const { startup: s, founder: f } = m
  const where = startupCities(s).join(', ') || s.city || ''
  const [top, ...rest] = m.reasons
  const status = record && <Postmark status={record.status} sentAt={record.sentAt} />
  return (
    <li
      style={enter !== null ? { animationDelay: `${enter * 40}ms` } : undefined}
      className={`relative grid grid-cols-[56px_1fr_auto] gap-x-4 border-t border-line px-4 py-6 [--hole:var(--color-raised)] first:border-t-0 hover:bg-raised-2 hover:[--hole:var(--color-raised-2)] has-[:focus-visible]:bg-raised-2 has-[:focus-visible]:[--hole:var(--color-raised-2)] sm:grid-cols-[56px_1fr_auto] sm:gap-x-6 sm:px-7 ${enter !== null ? 'row-in' : ''}`}
    >
      <Stamp src={s.logo} name={s.name} size="sm" />
      <div className="min-w-0 self-center">
        <h2 className="font-serif text-[1.375rem] leading-[1.15] tracking-[-0.01em]">{f.name}</h2>
        <p className="mt-1 text-[0.875rem] text-muted">
          {[f.title, s.name].filter(Boolean).join(', ')}
          {where && <span className="text-muted/70">, {where}</span>}
        </p>
        {top && (
          <p className="mt-3 max-w-[62ch] text-[0.9375rem] leading-snug">{top.fact}</p>
        )}
        {rest.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5 text-muted" aria-label="Also in common">
            {rest.slice(0, 3).map((r) => (
              <li key={r.kind + r.label} className="chip">
                {r.label}
              </li>
            ))}
          </ul>
        )}
        {status && <p className="mt-3">{status}</p>}
      </div>
      <ScoreRing score={m.score} className="-mr-1 size-14 self-start sm:size-[74px] sm:self-center" />
      <button
        type="button"
        data-nopress
        onClick={() => onOpen(f.id)}
        aria-label={`View profile of ${f.name}`}
        className="absolute inset-0 focus-visible:outline-offset-[-2px]"
      />
    </li>
  )
}
