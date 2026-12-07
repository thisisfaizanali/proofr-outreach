import { useEffect, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import startupsJson from '../data/startups.json'
import { aiSupport, polishEmail } from '../lib/ai'
import type { AiSupport } from '../lib/ai'
import { draftEmail } from '../lib/draft'
import { checkPolish } from '../lib/guard'
import type { GuardResult } from '../lib/guard'
import type { Match } from '../lib/match'
import { gmailUrl, mailtoUrl, STATUS_LABELS, withStatus } from '../lib/outreach'
import type { OutreachRecord, OutreachStatus } from '../lib/outreach'
import type { EmailGuess, Lexicon, Startup, UserProfile } from '../types'
import Postmark from './Postmark'
import PostmarkRing, { stampDate } from './PostmarkRing'
import { EmailBadge } from './ProfileDrawer'

const lexicon = lexiconJson as Lexicon
const startupNames = (startupsJson as Startup[]).map((s) => s.name)
const DATED: OutreachStatus[] = ['sent', 'replied', 'follow-up']

interface Props {
  record: OutreachRecord
  match: Match
  profile: UserProfile
  guess: EmailGuess | undefined
  onChange: (r: OutreachRecord) => void
  onDelete: () => void
}

const label = 'text-[0.875rem] font-medium text-muted'
const sheetLink = 'link px-0.5 font-medium decoration-sheet-ink/30 hover:decoration-sheet-ink'
const pill = 'whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium'

export default function Composer({ record, match, profile, guess, onChange, onDelete }: Props) {
  const [marked, setMarked] = useState(false)
  const [support, setSupport] = useState<AiSupport | null>(null)
  const [busy, setBusy] = useState<'loading' | 'writing' | null>(null)
  const [pct, setPct] = useState(0)
  const [progressText, setProgressText] = useState('')
  const [error, setError] = useState('')
  const [polished, setPolished] = useState<{ text: string; guard: GuardResult } | null>(null)

  useEffect(() => {
    void aiSupport().then(setSupport)
  }, [])
  const to = profile.email.trim()
  const words = record.body.split(/\s+/).filter(Boolean).length
  const sentAt = DATED.includes(record.status) ? record.sentAt : null
  // The cancellation only lands when it appears while you watch; an envelope that was
  // already sent when opened shows it at rest.
  const [sentOnOpen] = useState(Boolean(sentAt))

  const edit = (patch: Partial<OutreachRecord>) =>
    onChange({ ...record, ...patch, updatedAt: new Date().toISOString() })

  // Test mode: every send goes to the user's own address, never to the founder.
  const markSent = () => {
    if (record.status === 'draft') {
      onChange(withStatus(record, 'sent', new Date()))
      setMarked(true)
    }
  }

  const reset = () => {
    if (!window.confirm('Reset this email to the template? Your edits will be lost.')) return
    const d = draftEmail(profile, match)
    edit({ subject: d.subject, body: d.body, facts: d.facts })
  }

  const polish = async () => {
    setError('')
    setPolished(null)
    setPct(0)
    setProgressText('')
    setBusy('loading')
    try {
      const original = record.body
      const text = await polishEmail(original, record.facts, (f, t) => {
        setPct(Math.round(f * 100))
        setProgressText(t)
        if (f >= 1) setBusy('writing')
      })
      setBusy('writing')
      const allowedText = [
        original,
        ...record.facts,
        profile.name,
        profile.email,
        profile.headline,
        profile.pitch,
        ...profile.education,
        ...profile.companies,
        ...profile.skills,
        ...profile.interests,
        ...profile.roles,
        ...profile.cities,
      ].join('\n')
      const guard = checkPolish(text, original, {
        founderFirst: match.founder.name.trim().split(/\s+/)[0] ?? '',
        startupNames,
        currentStartup: match.startup.name,
        lexicon,
        allowedText,
      })
      setPolished({ text, guard })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The AI step failed.')
    } finally {
      setBusy(null)
    }
  }

  const useVersion = () => {
    if (!polished) return
    edit({ body: polished.text })
    setPolished(null)
  }

  const remove = () => {
    if (window.confirm('Delete this draft and its notes?')) onDelete()
  }

  return (
    <section aria-label="Composer" className="space-y-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="display text-[1.625rem] leading-tight sm:text-[1.875rem]">
          {match.founder.name} at {match.startup.name}
        </h2>
        <Postmark status={record.status} sentAt={record.sentAt} />
      </header>

      <div className="xl:grid xl:grid-cols-[1fr_13rem] xl:items-start xl:gap-7">
        <article className="relative rounded-sheet bg-aero text-sheet-ink shadow-envelope">
          <div aria-hidden="true" className="airmail-edge rounded-t-sheet" />
          {sentAt && (
            <PostmarkRing
              text={`Sent  ${stampDate(new Date(sentAt))}  Test send`}
              className={`sent-mark absolute right-2 top-3 w-[104px] text-airmail-ink sm:right-4 sm:top-4 sm:w-[136px] ${sentOnOpen ? '' : 'postmark-land'}`}
            />
          )}

          <dl className="grid grid-cols-1 items-baseline gap-y-1 border-b border-dashed border-sheet-ink/20 px-5 pb-4 pt-5 text-[0.875rem] sm:grid-cols-[5rem_1fr] sm:gap-y-2.5 sm:px-[30px]">
            <dt className="text-sheet-muted">To</dt>
            <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 pr-16 max-sm:mb-2 sm:pr-24">
              <span className="break-all">{to || 'No email set'}</span>
              <span className={`${pill} bg-airmail-stripe/12 text-airmail-ink`}>Test send to you</span>
            </dd>
            <dt className="text-sheet-muted">Founder</dt>
            <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 pr-16 max-sm:mb-2 sm:pr-24">
              <span className="break-all">{guess?.best ?? 'none'}</span>
              {guess?.best && <EmailBadge status={guess.status} tone="aero" />}
              <span className="text-[0.8125rem] text-sheet-muted">Not used in test mode.</span>
            </dd>
            {!to && (
              <dd className="text-[0.8125rem] max-sm:mb-2 sm:col-span-2 font-medium text-sheet-amber">
                Add your email in Background to send a test to yourself.
              </dd>
            )}
            <dt>
              <label htmlFor="c-subject" className="text-sheet-muted">
                Subject
              </label>
            </dt>
            <dd>
              <input
                id="c-subject"
                value={record.subject}
                onChange={(e) => edit({ subject: e.target.value })}
                className="w-full border-b border-sheet-ink/25 bg-transparent pb-1 font-semibold hover:border-sheet-ink/50 focus:border-post-deep focus:outline-post-deep"
              />
            </dd>
          </dl>

          <label className="block px-5 pt-6 sm:px-[30px]">
            <span className="sr-only">Body</span>
            <textarea
              rows={14}
              value={record.body}
              onChange={(e) => edit({ body: e.target.value })}
              className="field-sizing-content block min-h-[20rem] w-full max-w-[66ch] resize-none rounded-[3px] bg-transparent font-serif text-[17.5px] leading-[1.7] focus:outline-2 focus:outline-offset-[6px] focus:outline-post-deep"
            />
          </label>
          <p className="px-5 pb-5 pt-3 text-[0.8125rem] tabular-nums text-sheet-muted sm:px-[30px]">{words} words</p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-b-sheet bg-aero-shade px-5 py-4 sm:px-[30px]">
            {to ? (
              <>
                <a href={gmailUrl(to, record.subject, record.body)} target="_blank" rel="noopener noreferrer" onClick={markSent} className="btn btn-post">
                  Open in Gmail
                </a>
                <a href={mailtoUrl(to, record.subject, record.body)} onClick={markSent} className="btn btn-sheet">
                  Open in mail app
                </a>
              </>
            ) : (
              <>
                <button type="button" disabled className="btn btn-post">
                  Open in Gmail
                </button>
                <button type="button" disabled className="btn btn-sheet">
                  Open in mail app
                </button>
              </>
            )}
            <button type="button" onClick={reset} className={`${sheetLink} ml-1 py-2`}>
              Reset to template
            </button>
            {marked && record.status === 'sent' && (
              <span role="status" className="font-semibold text-sheet-green">
                Marked as sent
              </span>
            )}
          </div>
        </article>

        <aside aria-label="Facts used" className="mt-6 border-l-2 border-post py-1 pl-[18px] xl:sticky xl:top-24 xl:mt-0">
          <h3 className="mb-2.5 text-[0.8125rem] font-semibold text-muted">Facts this letter uses</h3>
          {record.facts.length ? (
            <ul className="space-y-2.5 font-serif text-base leading-[1.4]">
              {record.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="font-serif text-base text-muted">No shared facts in this draft.</p>
          )}
          <p className="mt-3 text-[0.8125rem] text-muted">Edits are yours. Keep it true.</p>
        </aside>
      </div>

      <div className="panel space-y-3 p-5">
        <h3 className="text-[1.0625rem] font-semibold">
          AI polish <span className="font-normal text-muted">(optional, on-device)</span>
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={polish} disabled={!support?.ok || busy !== null} className="btn btn-outline px-4 py-2.5">
            Polish with on-device AI
          </button>
          {support && !support.ok && <span className="text-[0.875rem] text-muted">{support.reason}</span>}
          {busy === 'writing' && (
            <span role="status" className="font-medium">
              Writing...
            </span>
          )}
        </div>
        {support?.ok && (
          <p className="text-[0.8125rem] text-muted">
            Runs Qwen2.5 1.5B in your browser with WebLLM. The first run downloads about 1 GB once, then it is
            cached. Nothing leaves your device.
          </p>
        )}
        {busy === 'loading' && (
          <div className="space-y-1">
            <progress
              value={pct}
              max={100}
              aria-label="Model download"
              className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-line-strong [&::-moz-progress-bar]:bg-post [&::-webkit-progress-bar]:bg-line-strong [&::-webkit-progress-value]:bg-post"
            />
            <p className="text-[0.8125rem] tabular-nums text-muted">
              {pct}% {progressText}
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="font-medium text-post-soft">
            {error} Your draft is unchanged.
          </p>
        )}
        {polished?.guard.ok && (
          <div className="sheet space-y-3 p-4 shadow-none sm:p-5">
            <p className="font-semibold text-sheet-green">Review the AI version</p>
            <p className="whitespace-pre-wrap font-serif text-[1.0625rem] leading-[1.65]">{polished.text}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={useVersion} className="btn btn-post px-4 py-2.5">
                Use this version
              </button>
              <button type="button" onClick={() => setPolished(null)} className="btn btn-sheet px-4 py-2.5">
                Discard
              </button>
            </div>
          </div>
        )}
        {polished && !polished.guard.ok && (
          <div className="space-y-3 rounded-chip border border-post/40 bg-post/10 p-4">
            <p role="alert" className="font-semibold text-post-soft">
              AI draft rejected, your draft is unchanged.
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-post-soft">
              {polished.guard.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <details>
              <summary className="cursor-pointer font-medium">Show rejected text</summary>
              <p className="mt-1 whitespace-pre-wrap text-muted">{polished.text}</p>
            </details>
            <button type="button" onClick={() => setPolished(null)} className="btn btn-outline px-4 py-2.5">
              Dismiss
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <label className="block space-y-1.5">
          <span className={label}>Status</span>
          <select
            value={record.status}
            onChange={(e) => onChange(withStatus(record, e.target.value as OutreachStatus, new Date()))}
            className="field"
          >
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className={label}>Notes</span>
          <textarea rows={3} value={record.notes} onChange={(e) => edit({ notes: e.target.value })} className="field" />
        </label>
      </div>

      <div className="flex justify-end border-t border-line pt-4">
        <button type="button" onClick={remove} className="link px-0.5 font-medium text-post-soft decoration-post-soft/40">
          Delete
        </button>
      </div>
    </section>
  )
}
