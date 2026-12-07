import { useEffect, useRef, useState } from 'react'
import domainsJson from '../data/domains.json'
import { matchLevel, startupCities } from '../lib/match'
import type { Match } from '../lib/match'
import type { DomainInfo, EmailGuess, EmailStatus } from '../types'
import Logo from './Logo'
import Threads from './Threads'

const domains = domainsJson as DomainInfo[]

interface Props {
  match: Match
  email: EmailGuess | undefined
  hasDraft: boolean
  onDraft: () => void
  onClose: () => void
}

const h = 'text-[1.0625rem] font-semibold'
const chip = 'rounded-chip border border-rule bg-paper px-2 py-0.5 text-[0.8125rem] text-ink'
const link = 'underline decoration-graphite/50 underline-offset-2 hover:text-post-dark hover:decoration-current'
const draftBtn = 'rounded-chip bg-post px-5 py-2.5 font-semibold text-white hover:bg-post-dark'
const section = 'space-y-3 border-t border-rule pt-6'

const BADGE: Record<EmailStatus, { label: string; cls: string }> = {
  verified: { label: 'Verified', cls: 'bg-stamp/10 text-stamp' },
  published: { label: 'Published', cls: 'bg-stamp/10 text-stamp' },
  'pattern-learned': { label: 'Pattern learned', cls: 'bg-airmail-tint text-airmail' },
  'catch-all': { label: 'Catch-all', cls: 'bg-amber/10 text-amber' },
  guess: { label: 'Guess', cls: 'bg-paper text-graphite border border-rule' },
  'no-mx': { label: 'No mail server', cls: 'bg-paper text-graphite border border-rule' },
  'no-domain': { label: 'No domain', cls: 'bg-paper text-graphite border border-rule' },
}

export function EmailBadge({ status }: { status: EmailStatus }) {
  const b = BADGE[status]
  return <span className={`rounded-chip px-2 py-0.5 text-[0.8125rem] font-medium ${b.cls}`}>{b.label}</span>
}

function Chips({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? (
    <ul className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((x) => (
        <li key={x} className={chip}>
          {x}
        </li>
      ))}
    </ul>
  ) : (
    <p className="mt-1 text-graphite">{empty}</p>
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
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
        className="drawer-in relative h-full w-full max-w-xl space-y-6 overflow-y-auto border-l border-rule bg-sheet p-5 shadow-float focus:outline-none sm:p-8"
      >
        <div className="flex items-start gap-4">
          <Logo src={s.logo} name={s.name} className="size-12" />
          <div className="min-w-0 flex-1">
            <h2 id="drawer-title" className="text-[1.5rem] font-extrabold leading-tight">
              {f.name}
            </h2>
            <p className="text-graphite">{[f.title, s.name].filter(Boolean).join(' at ')}</p>
            <p className="mt-1 flex flex-wrap gap-x-4 text-[0.875rem] text-graphite">
              {f.linkedin && (
                <a href={f.linkedin} target="_blank" rel="noopener noreferrer" className={link}>
                  LinkedIn
                </a>
              )}
              <a href={s.ycUrl} target="_blank" rel="noopener noreferrer" className={link}>
                YC page
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-chip border border-rule px-3 py-1.5 font-medium hover:border-ink"
          >
            Close
          </button>
        </div>

        <button type="button" onClick={onDraft} className={draftBtn}>
          {draftLabel}
        </button>

        <section aria-labelledby="share-h" className="space-y-4 border-t border-rule pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 id="share-h" className={h}>
              What you share
            </h3>
            <p className="text-[0.8125rem] text-graphite">
              {level} match, score {match.score}
            </p>
          </div>
          <div className="max-w-[460px]">
            <Threads
              left="You"
              rightLabel={`${f.name.trim().split(/\s+/)[0]} at ${s.name}`}
              rightLogo={s.logo}
              facts={match.reasons.slice(0, 4).map((r) => r.label)}
              animate
            />
          </div>
          {match.reasons.length ? (
            <ul className="space-y-2">
              {match.reasons.map((r) => (
                <li key={r.kind + r.label} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-post" />
                  {r.fact}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-graphite">No overlap found with your profile.</p>
          )}
        </section>

        <section aria-label="Email" className={section}>
          <h3 className={h}>Email</h3>
          {email ? (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <EmailBadge status={email.status} />
                {email.evidence}
              </p>
              {top.length > 0 && (
                <ul className="space-y-1">
                  {top.map((c) => (
                    <li key={c.email}>
                      <span className="font-mono text-[0.875rem]">{c.email}</span>{' '}
                      <span className="text-graphite">({c.pattern})</span>
                      {c.smtp && <span className="text-graphite">, {c.smtp} by the mail server</span>}
                    </li>
                  ))}
                </ul>
              )}
              {company.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-[0.875rem] font-semibold">Company addresses</h4>
                  <ul className="space-y-1">
                    {company.map((c) => (
                      <li key={c.email}>
                        <span className="font-mono text-[0.875rem]">{c.email}</span>{' '}
                        <a href={c.source} target="_blank" rel="noopener noreferrer" className={link}>
                          source
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-[0.8125rem] text-graphite">Never sent to real founders in this demo.</p>
            </>
          ) : (
            <p className="text-graphite">No email guess for this founder.</p>
          )}
        </section>

        <section aria-label="Company" className={section}>
          <h3 className={h}>Company</h3>
          <p className="font-semibold">{s.name}</p>
          {s.oneLiner && <p>{s.oneLiner}</p>}
          {s.description && (
            <div>
              <p className={`text-graphite ${more ? '' : 'line-clamp-6'}`}>{s.description}</p>
              <button
                type="button"
                aria-expanded={more}
                onClick={() => setMore(!more)}
                className={`${link} rounded-chip`}
              >
                {more ? 'Show less' : 'Show more'}
              </button>
            </div>
          )}
          <Chips items={s.tags} empty="" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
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
          <p className="flex flex-wrap gap-4">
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

        <section aria-label="Person" className={section}>
          <h3 className={h}>Person</h3>
          <p>{f.bio ?? 'No bio on the YC page.'}</p>
          <div>
            <h4 className="text-[0.875rem] font-semibold">Education</h4>
            <Chips items={f.education} empty="None found." />
          </div>
          <div>
            <h4 className="text-[0.875rem] font-semibold">Past companies</h4>
            <Chips items={f.pastCompanies} empty="None found." />
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-6">
          <p className="text-[0.8125rem] text-graphite">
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
      <dt className="text-graphite">{k}</dt>
      <dd>{v}</dd>
    </>
  )
}
