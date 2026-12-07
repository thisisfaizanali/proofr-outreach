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
import { EmailBadge } from './ProfileDrawer'

const lexicon = lexiconJson as Lexicon
const startupNames = (startupsJson as Startup[]).map((s) => s.name)

interface Props {
  record: OutreachRecord
  match: Match
  profile: UserProfile
  guess: EmailGuess | undefined
  onChange: (r: OutreachRecord) => void
  onDelete: () => void
}

const field = 'w-full rounded-chip border border-rule bg-sheet px-3 py-2 text-[0.9375rem] hover:border-graphite/60'
const label = 'text-[0.875rem] font-semibold text-graphite'
const btn = 'inline-block rounded-chip px-4 py-2 font-semibold'
const primary = `${btn} bg-post text-white hover:bg-post-dark`
const secondary = `${btn} border border-ink text-ink hover:bg-paper`
const quiet = 'rounded-chip px-1 font-medium text-graphite underline underline-offset-2 hover:text-ink'
const disabled = 'disabled:cursor-not-allowed disabled:opacity-40'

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
    <section aria-label="Composer" className="space-y-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-[1.5rem] font-extrabold leading-tight">
          {match.founder.name} at {match.startup.name}
        </h2>
        <Postmark status={record.status} sentAt={record.sentAt} />
      </header>

      <div className="space-y-2.5 rounded-panel border border-rule bg-paper p-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={label}>To</span>
          <span className="break-all">{to || 'No email set'}</span>
          <span className="rounded-chip bg-airmail-tint px-2 py-0.5 text-[0.8125rem] font-medium text-airmail">
            Test mode: sends to you
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-graphite">
          <span className={label}>Founder&apos;s address</span>
          <span className="break-all">{guess?.best ?? 'none'}</span>
          {guess?.best && <EmailBadge status={guess.status} />}
          <span className="text-[0.8125rem]">Not used in test mode.</span>
        </p>
        {!to && <p className="text-[0.8125rem] font-medium text-amber">Add your email in Background to send a test to yourself.</p>}
        <label className="flex items-baseline gap-3 border-b border-graphite/50 pb-1 focus-within:border-post">
          <span className={label}>Subject</span>
          <input
            value={record.subject}
            onChange={(e) => edit({ subject: e.target.value })}
            className="min-w-0 flex-1 bg-transparent font-semibold focus:outline-none"
          />
        </label>
      </div>

      <div className="xl:grid xl:grid-cols-[1fr_13rem] xl:items-start xl:gap-6">
        <div className="rounded-panel border border-rule bg-sheet p-5 sm:p-8">
          <label className="block">
            <span className="sr-only">Body</span>
            <textarea
              rows={16}
              value={record.body}
              onChange={(e) => edit({ body: e.target.value })}
              className="field-sizing-content block min-h-[22rem] w-full max-w-[68ch] resize-none bg-transparent font-serif text-[1.0625rem] leading-[1.65] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-post"
            />
          </label>
          <p className="mt-3 text-[0.8125rem] text-graphite">{words} words</p>
        </div>

        <aside aria-label="Facts used" className="mt-4 xl:sticky xl:top-24 xl:mt-0">
          <h3 className="text-[0.875rem] font-semibold">Facts used</h3>
          {record.facts.length ? (
            <ul className="mt-2 space-y-2 text-[0.875rem]">
              {record.facts.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-post" />
                  {f}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[0.875rem] text-graphite">No shared facts in this draft.</p>
          )}
          <p className="mt-3 text-[0.8125rem] text-graphite">Edits are yours. Keep it true.</p>
        </aside>
      </div>

      <div className="space-y-3 rounded-panel border border-rule bg-sheet p-4 sm:p-5">
        <h3 className="text-[1.0625rem] font-semibold">AI polish (optional, on-device)</h3>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={polish} disabled={!support?.ok || busy !== null} className={`${secondary} ${disabled}`}>
            Polish with on-device AI
          </button>
          {support && !support.ok && <span className="text-[0.875rem] text-graphite">{support.reason}</span>}
          {busy === 'writing' && (
            <span role="status" className="font-medium">
              Writing...
            </span>
          )}
        </div>
        {support?.ok && (
          <p className="text-[0.8125rem] text-graphite">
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
              className="block h-1.5 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-post [&::-webkit-progress-bar]:bg-rule [&::-webkit-progress-value]:bg-post"
            />
            <p className="text-[0.8125rem] text-graphite">
              {pct}% {progressText}
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="font-medium text-post-dark">
            {error} Your draft is unchanged.
          </p>
        )}
        {polished?.guard.ok && (
          <div className="space-y-3 rounded-chip border border-stamp/40 bg-stamp/10 p-3">
            <p className="font-semibold text-stamp">Review the AI version</p>
            <p className="whitespace-pre-wrap font-serif text-[1.0625rem] leading-[1.65]">{polished.text}</p>
            <div className="flex gap-2">
              <button type="button" onClick={useVersion} className={primary}>
                Use this version
              </button>
              <button type="button" onClick={() => setPolished(null)} className={secondary}>
                Discard
              </button>
            </div>
          </div>
        )}
        {polished && !polished.guard.ok && (
          <div className="space-y-3 rounded-chip border border-post/40 bg-post-tint p-3">
            <p role="alert" className="font-semibold text-post-dark">
              AI draft rejected, your draft is unchanged.
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-post-dark">
              {polished.guard.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <details>
              <summary className="cursor-pointer font-medium">Show rejected text</summary>
              <p className="mt-1 whitespace-pre-wrap">{polished.text}</p>
            </details>
            <button type="button" onClick={() => setPolished(null)} className={secondary}>
              Dismiss
            </button>
          </div>
        )}
      </div>

      <div className="space-y-5 border-t border-rule pt-5">
        <div className="flex flex-wrap items-center gap-3">
          {to ? (
            <>
              <a
                href={gmailUrl(to, record.subject, record.body)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={markSent}
                className={primary}
              >
                Open in Gmail
              </a>
              <a href={mailtoUrl(to, record.subject, record.body)} onClick={markSent} className={secondary}>
                Open in mail app
              </a>
            </>
          ) : (
            <>
              <button type="button" disabled className={`${primary} ${disabled}`}>
                Open in Gmail
              </button>
              <button type="button" disabled className={`${secondary} ${disabled}`}>
                Open in mail app
              </button>
            </>
          )}
          <button type="button" onClick={reset} className={quiet}>
            Reset to template
          </button>
          {marked && record.status === 'sent' && (
            <span role="status" className="font-semibold text-stamp">
              Marked as sent
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
          <label className="block space-y-1.5">
            <span className={label}>Status</span>
            <select
              value={record.status}
              onChange={(e) => onChange(withStatus(record, e.target.value as OutreachStatus, new Date()))}
              className={field}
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
            <textarea rows={3} value={record.notes} onChange={(e) => edit({ notes: e.target.value })} className={field} />
          </label>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={remove} className="rounded-chip px-1 font-medium text-post-dark underline-offset-2 hover:underline">
            Delete
          </button>
        </div>
      </div>
    </section>
  )
}
