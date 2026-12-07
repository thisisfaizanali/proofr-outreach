import { useEffect, useRef, useState } from 'react'
import domainsJson from '../data/domains.json'
import { matchLevel, startupCities } from '../lib/match'
import type { Match } from '../lib/match'
import type { DomainInfo, EmailGuess, EmailStatus } from '../types'

const domains = domainsJson as DomainInfo[]

interface Props {
  match: Match
  email: EmailGuess | undefined
  hasDraft: boolean
  onDraft: () => void
  onClose: () => void
}

const h = 'text-xs font-semibold uppercase tracking-wide text-slate-500'
const chip = 'rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700'
const link = 'text-indigo-700 underline hover:text-indigo-900'
const draftBtn =
  'rounded-lg border border-indigo-600 bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2'

const BADGE: Record<EmailStatus, { label: string; cls: string }> = {
  verified: { label: 'Verified', cls: 'bg-emerald-100 text-emerald-800' },
  published: { label: 'Published', cls: 'bg-emerald-100 text-emerald-800' },
  'pattern-learned': { label: 'Pattern learned', cls: 'bg-indigo-100 text-indigo-800' },
  'catch-all': { label: 'Catch-all', cls: 'bg-amber-100 text-amber-800' },
  guess: { label: 'Guess', cls: 'bg-slate-100 text-slate-700' },
  'no-mx': { label: 'No mail server', cls: 'bg-slate-100 text-slate-700' },
  'no-domain': { label: 'No domain', cls: 'bg-slate-100 text-slate-700' },
}

export function EmailBadge({ status }: { status: EmailStatus }) {
  const b = BADGE[status]
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span>
}

function Chips({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? (
    <ul className="mt-1 flex flex-wrap gap-1.5">
      {items.map((x) => (
        <li key={x} className={chip}>
          {x}
        </li>
      ))}
    </ul>
  ) : (
    <p className="mt-1 text-sm text-slate-500">{empty}</p>
  )
}

export default function ProfileDrawer({ match, email, hasDraft, onDraft, onClose }: Props) {
  const { startup: s, founder: f } = match
  const panel = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus()
    }
  }, [])

  const level = matchLevel(match.score)
  const cities = startupCities(s).join(', ') || s.city
  const top = email?.best
    ? [...email.candidates].sort((a, b) => Number(b.email === email.best) - Number(a.email === email.best)).slice(0, 3)
    : []
  const company = (domains.find((d) => d.startupId === s.id)?.emails ?? [])
    .filter((e) => e.kind === 'role' && !/^no-?reply@/.test(e.email))
    .slice(0, 4)
  const draftLabel = hasDraft ? 'Open draft' : 'Draft email'

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
        className="relative h-full w-full max-w-xl space-y-6 overflow-y-auto bg-white p-5 shadow-xl focus:outline-none sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="drawer-title" className="text-xl font-bold text-slate-900">
              {f.name}
            </h2>
            <p className="text-sm text-slate-600">{[f.title, s.name].filter(Boolean).join(' at ')}</p>
            {f.linkedin && (
              <a href={f.linkedin} target="_blank" rel="noopener noreferrer" className={`${link} text-sm`}>
                LinkedIn
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            Close
          </button>
        </div>

        <button type="button" onClick={onDraft} className={draftBtn}>
          {draftLabel}
        </button>

        <section aria-label="Person" className="space-y-3">
          <p className="text-sm text-slate-700">{f.bio ?? 'No bio on the YC page.'}</p>
          <div>
            <h3 className={h}>Education</h3>
            <Chips items={f.education} empty="None found." />
          </div>
          <div>
            <h3 className={h}>Past companies</h3>
            <Chips items={f.pastCompanies} empty="None found." />
          </div>
        </section>

        <section aria-label="Why you match">
          <h3 className={h}>
            Why you match: {match.score} ({level})
          </h3>
          {match.reasons.length ? (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {match.reasons.map((r) => (
                <li key={r.kind + r.label}>{r.fact}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-500">No overlap found with your profile.</p>
          )}
        </section>

        <section aria-label="Company" className="space-y-2">
          <h3 className={h}>Company</h3>
          <p className="font-semibold text-slate-900">{s.name}</p>
          {s.oneLiner && <p className="text-sm text-slate-700">{s.oneLiner}</p>}
          {s.description && (
            <div>
              <p className={`text-sm text-slate-600 ${more ? '' : 'line-clamp-6'}`}>{s.description}</p>
              <button
                type="button"
                aria-expanded={more}
                onClick={() => setMore(!more)}
                className={`${link} text-sm`}
              >
                {more ? 'Show less' : 'Show more'}
              </button>
            </div>
          )}
          <Chips items={s.tags} empty="" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {s.batch && <Row k="Batch" v={s.batch} />}
            {s.teamSize !== null && <Row k="Team size" v={String(s.teamSize)} />}
            {cities && <Row k="Location" v={cities} />}
            {s.hiring && (
              <>
                <Row k="Open role" v={s.hiring.role} />
                <Row k="Role location" v={s.hiring.location} />
                <Row k="Experience" v={s.hiring.experience} />
                <Row k="Posted" v={s.hiring.postingAge} />
              </>
            )}
          </dl>
          <p className="flex flex-wrap gap-4 text-sm">
            {s.website && (
              <a href={s.website} target="_blank" rel="noopener noreferrer" className={link}>
                Website
              </a>
            )}
            <a href={s.ycUrl} target="_blank" rel="noopener noreferrer" className={link}>
              YC page
            </a>
            {s.hiring && (
              <a href={s.jobsUrl} target="_blank" rel="noopener noreferrer" className={link}>
                View jobs
              </a>
            )}
          </p>
        </section>

        <section aria-label="Email" className="space-y-2">
          <h3 className={h}>Email</h3>
          {email ? (
            <>
              <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                <EmailBadge status={email.status} />
                {email.evidence}
              </p>
              {top.length > 0 && (
                <ul className="space-y-1 text-sm">
                  {top.map((c) => (
                    <li key={c.email}>
                      <span className="font-mono text-slate-900">{c.email}</span>{' '}
                      <span className="text-slate-500">({c.pattern})</span>
                      {c.smtp && <span className="text-slate-500">, {c.smtp} by the mail server</span>}
                    </li>
                  ))}
                </ul>
              )}
              {company.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-medium text-slate-500">Company addresses</h4>
                  <ul className="space-y-1 text-sm">
                    {company.map((c) => (
                      <li key={c.email}>
                        <span className="font-mono text-slate-900">{c.email}</span>{' '}
                        <a href={c.source} target="_blank" rel="noopener noreferrer" className={link}>
                          source
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs text-slate-500">Never sent to real founders in this demo.</p>
            </>
          ) : (
            <p className="text-sm text-slate-500">No email guess for this founder.</p>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">
            Source:{' '}
            <a href={f.source} target="_blank" rel="noopener noreferrer" className={link}>
              YC company page
            </a>
          </p>
          <button type="button" onClick={onDraft} className={draftBtn}>
            {draftLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-slate-800">{v}</dd>
    </>
  )
}
