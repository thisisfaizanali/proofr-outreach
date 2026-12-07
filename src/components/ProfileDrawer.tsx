import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import domainsJson from '../data/domains.json'
import { matchLevel, startupCities } from '../lib/match'
import type { Match } from '../lib/match'
import { recheckEmail } from '../lib/sync'
import type { LiveEmail } from '../lib/sync'
import type { DomainInfo, EmailGuess, EmailStatus } from '../types'
import PostmarkRing from './PostmarkRing'
import Stamp from './Stamp'
import Threads from './Threads'

const domains = domainsJson as DomainInfo[]

interface Props {
  match: Match
  email: EmailGuess | undefined
  hasDraft: boolean
  canRecheck: boolean
  onDraft: () => void
  onClose: () => void
}

const h = 'text-[1.0625rem] font-semibold'
const subh = 'text-[0.875rem] font-medium text-muted'
const link = 'link hover:text-fg'
const section = 'space-y-3 border-t border-line pt-6'
const RING_AT_REST = { transform: 'rotate(-14deg)', transformOrigin: '27% 50%', opacity: 0.85 }
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Tone = 'dark' | 'aero'
const BADGE: Record<EmailStatus, { label: string; dark: string; aero: string }> = {
  verified: { label: 'Verified', dark: 'bg-green/12 text-green', aero: 'bg-sheet-green/10 text-sheet-green' },
  published: { label: 'Published', dark: 'bg-green/12 text-green', aero: 'bg-sheet-green/10 text-sheet-green' },
  'pattern-learned': { label: 'Pattern learned', dark: 'bg-air/12 text-air', aero: 'bg-airmail-ink/10 text-airmail-ink' },
  'catch-all': { label: 'Catch-all', dark: 'bg-gold/12 text-gold', aero: 'bg-sheet-amber/10 text-sheet-amber' },
  guess: { label: 'Guess', dark: 'border border-line-strong text-muted', aero: 'bg-sheet-ink/8 text-sheet-muted' },
  'no-mx': { label: 'No mail server', dark: 'border border-line-strong text-muted', aero: 'bg-sheet-ink/8 text-sheet-muted' },
  'no-domain': { label: 'No domain', dark: 'border border-line-strong text-muted', aero: 'bg-sheet-ink/8 text-sheet-muted' },
}

export function EmailBadge({ status, tone = 'dark' }: { status: EmailStatus; tone?: Tone }) {
  const b = BADGE[status]
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium ${b[tone]}`}>{b.label}</span>
}

function Chips({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? (
    <ul className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((x) => (
        <li key={x} className="chip">
          {x}
        </li>
      ))}
    </ul>
  ) : (
    <p className="mt-1 text-muted">{empty}</p>
  )
}

const PROVIDER = { google: 'Google', microsoft: 'Microsoft', zoho: 'Zoho', other: 'another provider' }

function checkText(live: LiveEmail['live']) {
  if (!live) return 'Could not reach the checker'
  if (!live.mx) return 'Checked just now: the domain has no mail server'
  return `Checked just now: domain accepts mail (${PROVIDER[live.provider ?? 'other']})`
}

export default function ProfileDrawer({ match, email, hasDraft, canRecheck, onDraft, onClose }: Props) {
  const { startup: s, founder: f } = match
  const panel = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const ring = useRef<SVGSVGElement>(null)
  const [more, setMore] = useState(false)
  const [today] = useState(() => new Date())
  const [check, setCheck] = useState<'busy' | string | null>(null)
  const recheck = () => {
    setCheck('busy')
    recheckEmail(f.id).then(
      (r) => setCheck(checkText(r.live)),
      () => setCheck(checkText(null)),
    )
  }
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

  // Slide in before the first paint so the panel never flashes at rest.
  useLayoutEffect(() => {
    if (reducedMotion()) return
    panel.current?.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], {
      duration: 260,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    })
    overlay.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
  }, [])

  // The postmark presses once more, then we go to the draft. Kept under 250ms.
  const draft = () => {
    const el = ring.current
    if (!el || reducedMotion()) return onDraft()
    el.animate(
      [
        { transform: 'rotate(-14deg) scale(1.3)', opacity: 0.3 },
        { transform: 'rotate(-14deg) scale(1)', opacity: 0.85 },
      ],
      { duration: 180, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
    ).finished.then(onDraft, onDraft)
  }

  const level = matchLevel(match.score)
  const cities = startupCities(s).join(', ') || s.city
  const top = email?.best
    ? [...email.candidates].sort((a, b) => Number(b.email === email.best) - Number(a.email === email.best)).slice(0, 3)
    : []
  const company = (domains.find((d) => d.startupId === s.id)?.emails ?? [])
    .filter((e) => e.kind === 'role' && !/^no-?reply@/.test(e.email))
    .slice(0, 4)
  const draftLabel = hasDraft ? 'Open draft' : 'Draft email'
  const postmark = [`${level} match`, startupCities(s)[0] || s.city || '']

  const links = (
    <>
      {f.linkedin && (
        <a href={f.linkedin} target="_blank" rel="noopener noreferrer" className={link}>
          LinkedIn
        </a>
      )}
      <a href={s.ycUrl} target="_blank" rel="noopener noreferrer" className={link}>
        YC page
      </a>
    </>
  )

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div ref={overlay} className="absolute inset-0 bg-ground/70 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
        className="relative h-full w-full max-w-xl space-y-7 overflow-y-auto border-l border-line bg-raised p-5 shadow-[-30px_0_60px_-30px_rgb(0_0_0/0.6)] [--hole:var(--color-raised)] focus:outline-none sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="relative">
            <Stamp src={s.logo} name={s.name} size="md" />
            <PostmarkRing ref={ring} parts={postmark} date={today} className="absolute left-9 top-6 w-[150px] text-post" style={RING_AT_REST} />
          </div>
          <div className="flex items-center gap-5 text-[0.875rem] text-muted">
            <span className="hidden gap-5 sm:flex">{links}</span>
            <button type="button" onClick={onClose} className="btn btn-outline px-3.5 py-2 text-fg">
              Close
            </button>
          </div>
        </div>

        <div className="pt-3">
          <h2 id="drawer-title" className="display text-[2.25rem] leading-[1.05]">
            {f.name}
          </h2>
          <p className="mt-3 text-muted">{[f.title, s.name].filter(Boolean).join(' at ')}</p>
          <p className="mt-2 flex gap-5 text-[0.875rem] text-muted sm:hidden">{links}</p>
          <button type="button" onClick={draft} className="btn btn-post mt-6">
            {draftLabel}
          </button>
        </div>

        <section aria-labelledby="share-h" className="sheet space-y-4 p-5 shadow-[0_24px_50px_-28px_rgb(0_0_0/0.7)] sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 id="share-h" className="font-serif text-[1.375rem] leading-tight">
              What you share
            </h3>
            <p className="text-[0.8125rem] text-sheet-muted">
              {level} match, score {match.score}
            </p>
          </div>
          <div className="max-w-[460px]">
            <Threads
              left="You"
              rightLabel={`${f.name.trim().split(/\s+/)[0]} at ${s.name}`}
              founder={f.name}
              facts={match.reasons.slice(0, 4).map((r) => r.label)}
              animate
              delay={200}
            />
          </div>
          {match.reasons.length ? (
            <ul className="space-y-2 font-serif text-[1.0625rem] leading-[1.45]">
              {match.reasons.map((r) => (
                <li key={r.kind + r.label} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-post-deep" />
                  {r.fact}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sheet-muted">No overlap found with your profile.</p>
          )}
        </section>

        <section aria-label="Email" className={section}>
          <h3 className={h}>Email</h3>
          {email ? (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <EmailBadge status={email.status} />
                <span className="text-muted">{email.evidence}</span>
              </p>
              {top.length > 0 && (
                <ul className="space-y-1">
                  {top.map((c) => (
                    <li key={c.email} className="break-all">
                      <span className="font-medium">{c.email}</span>{' '}
                      <span className="text-muted">({c.pattern})</span>
                      {c.smtp && <span className="text-muted">, {c.smtp} by the mail server</span>}
                    </li>
                  ))}
                </ul>
              )}
              {company.length > 0 && (
                <div className="space-y-1 pt-1">
                  <h4 className={subh}>Company addresses</h4>
                  <ul className="space-y-1">
                    {company.map((c) => (
                      <li key={c.email} className="break-all">
                        <span className="font-medium">{c.email}</span>{' '}
                        <a href={c.source} target="_blank" rel="noopener noreferrer" className={`${link} text-muted`}>
                          source
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {canRecheck && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <button type="button" onClick={recheck} disabled={check === 'busy'} className={`${link} text-fg disabled:opacity-60`}>
                    Recheck domain
                  </button>
                  {check && (
                    <span role="status" className="text-[0.875rem] text-muted">
                      {check === 'busy' ? 'Checking...' : check}
                    </span>
                  )}
                </p>
              )}
              <p className="text-[0.8125rem] text-muted">Never sent to real founders in this demo.</p>
            </>
          ) : (
            <p className="text-muted">No email guess for this founder.</p>
          )}
        </section>

        <section aria-label="Company" className={section}>
          <h3 className={h}>Company</h3>
          <p className="font-serif text-[1.25rem] leading-tight">{s.name}</p>
          {s.oneLiner && <p>{s.oneLiner}</p>}
          {s.description && (
            <div>
              <p className={`text-muted ${more ? '' : 'line-clamp-6'}`}>{s.description}</p>
              <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`${link} mt-1 text-fg`}>
                {more ? 'Show less' : 'Show more'}
              </button>
            </div>
          )}
          <Chips items={s.tags} empty="" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 pt-1">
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
          <p className="flex flex-wrap gap-x-5 gap-y-1">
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
          <p className="text-muted">{f.bio ?? 'No bio on the YC page.'}</p>
          <div>
            <h4 className={subh}>Education</h4>
            <Chips items={f.education} empty="None found." />
          </div>
          <div>
            <h4 className={subh}>Past companies</h4>
            <Chips items={f.pastCompanies} empty="None found." />
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
          <p className="text-[0.8125rem] text-muted">
            Source:{' '}
            <a href={f.source} target="_blank" rel="noopener noreferrer" className={link}>
              YC company page
            </a>
          </p>
          <button type="button" onClick={draft} className="btn btn-post">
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
      <dt className="text-muted">{k}</dt>
      <dd>{v}</dd>
    </>
  )
}
