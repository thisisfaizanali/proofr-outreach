import { useMemo, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import startupsJson from '../data/startups.json'
import { rankAll, startupCities } from '../lib/match'
import type { Match, ReasonKind } from '../lib/match'
import type { OutreachRecord } from '../lib/outreach'
import type { Lexicon, Startup, UserProfile } from '../types'
import Postmark from './Postmark'
import ScoreRing from './ScoreRing'
import Stamp from './Stamp'

const startups = startupsJson as Startup[]
const lexicon = lexiconJson as Lexicon
const industries = [...new Set(startups.flatMap((s) => (s.industry ? [s.industry] : [])))].sort()

// Red for shared schools and companies, air blue for role and skill fit, muted for the rest.
const DOT: Record<ReasonKind, string> = {
  school: 'bg-post',
  company: 'bg-post',
  skill: 'bg-air',
  role: 'bg-air',
  interest: '',
  city: '',
  hiring: '',
}

interface Props {
  profile: UserProfile
  records: Record<string, OutreachRecord>
  onOpen: (founderId: string) => void
}

const fieldCls = 'field w-auto bg-raised py-2.5'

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
    <div>
      <h1 className="display text-[30px] leading-[1.08] sm:text-[40px]">Founders you share something with</h1>
      <p className="mt-2 text-muted">
        {all.length} founders at {startups.length} startups, ranked by what you have in common.
      </p>

      <div className="mb-5 mt-7 flex flex-wrap items-center gap-x-3 gap-y-2.5">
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
        <label className="flex items-center gap-2 px-1 py-2 text-muted hover:text-fg">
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
        <p role="status" className="panel p-10 text-center text-muted">
          No founders match these filters. Clear the search or filters to see everyone.
        </p>
      ) : (
        <ul className="panel overflow-hidden">
          {shown.map((m) => (
            <Row key={m.founder.id} m={m} record={records[m.founder.id]} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </div>
  )
}

function Row({ m, record, onOpen }: { m: Match; record: OutreachRecord | undefined; onOpen: (id: string) => void }) {
  const { startup: s, founder: f } = m
  const where = startupCities(s).join(', ') || s.city || ''
  const meta = [[f.title, s.name].filter(Boolean).join(', '), s.oneLiner?.replace(/\.\s*$/, ''), where]
    .filter(Boolean)
    .join('. ')
  const status = record && <Postmark status={record.status} sentAt={record.sentAt} />
  return (
    <li className="relative grid grid-cols-[56px_1fr] gap-x-4 border-t border-line px-4 py-[18px] [--hole:var(--color-raised)] first:border-t-0 hover:bg-raised-2 hover:[--hole:var(--color-raised-2)] has-[:focus-visible]:bg-raised-2 has-[:focus-visible]:[--hole:var(--color-raised-2)] sm:grid-cols-[56px_1fr_auto] sm:items-center sm:gap-x-5 sm:px-[22px]">
      <Stamp src={s.logo} name={s.name} size="sm" />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif text-[1.3125rem] leading-[1.2] tracking-[-0.01em]">{f.name}</h2>
          <ScoreRing score={m.score} className="-mr-1 -mt-1 size-14 sm:hidden" />
        </div>
        <p className="mt-0.5 text-[0.875rem] text-muted">{meta}</p>
        {m.reasons.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Why you match">
            {m.reasons.slice(0, 4).map((r) => (
              <li key={r.kind + r.label} className="chip">
                <span aria-hidden="true" className={`dot ${DOT[r.kind]}`} />
                {r.label}
              </li>
            ))}
          </ul>
        )}
        {status && <p className="mt-3 sm:hidden">{status}</p>}
      </div>
      <div className="hidden items-center gap-5 sm:flex">
        {status}
        <ScoreRing score={m.score} className="-mr-1.5 size-[74px]" />
      </div>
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
