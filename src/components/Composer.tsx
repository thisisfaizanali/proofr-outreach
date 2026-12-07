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

const field =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600'
const label = 'text-xs font-semibold uppercase tracking-wide text-slate-500'
const btn =
  'rounded-lg border px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2'
const primary = `${btn} border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700`
const secondary = `${btn} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`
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
    <section aria-label="Composer" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <header>
        <h2 className="text-lg font-semibold text-slate-900">
          {match.founder.name} at {match.startup.name}
        </h2>
      </header>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={label}>To</span>
          <span className="break-all text-sm text-slate-900">{to || 'No email set'}</span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
            Test mode: sends to you
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          Founder&apos;s address (not used in test mode): <span className="break-all">{guess?.best ?? 'none'}</span>
          {guess?.best && <EmailBadge status={guess.status} />}
        </p>
        {!to && (
          <p className="text-xs text-amber-800">Add your email in Background to send a test to yourself.</p>
        )}
      </div>

      <label className="block space-y-1">
        <span className={label}>Subject</span>
        <input value={record.subject} onChange={(e) => edit({ subject: e.target.value })} className={field} />
      </label>

      <label className="block space-y-1">
        <span className={label}>Body</span>
        <textarea
          rows={14}
          value={record.body}
          onChange={(e) => edit({ body: e.target.value })}
          className={`${field} leading-relaxed`}
        />
        <span className="block text-xs text-slate-500">{words} words</span>
      </label>

      <div className="space-y-2 rounded-xl border border-slate-200 p-3">
        <h3 className={label}>AI polish (optional, on-device)</h3>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={polish}
            disabled={!support?.ok || busy !== null}
            className={`${secondary} ${disabled}`}
          >
            Polish with on-device AI
          </button>
          {support && !support.ok && <span className="text-xs text-slate-600">{support.reason}</span>}
          {busy === 'writing' && (
            <span role="status" className="text-sm text-slate-700">
              Writing...
            </span>
          )}
        </div>
        {support?.ok && (
          <p className="text-xs text-slate-500">
            Runs Qwen2.5 1.5B in your browser with WebLLM. The first run downloads about 1 GB once, then it is
            cached. Nothing leaves your device.
          </p>
        )}
        {busy === 'loading' && (
          <div className="space-y-1">
            <progress value={pct} max={100} aria-label="Model download" className="h-2 w-full" />
            <p className="text-xs text-slate-600">
              {pct}% {progressText}
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error} Your draft is unchanged.
          </p>
        )}
        {polished?.guard.ok && (
          <div className="space-y-2 rounded-lg bg-emerald-50 p-3">
            <p className="text-xs font-semibold text-emerald-800">Review the AI version</p>
            <p className="whitespace-pre-wrap text-sm text-slate-900">{polished.text}</p>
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
          <div className="space-y-2 rounded-lg bg-rose-50 p-3">
            <p role="alert" className="text-sm font-semibold text-rose-800">
              AI draft rejected, your draft is unchanged.
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-rose-800">
              {polished.guard.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <details className="text-sm text-slate-700">
              <summary className="cursor-pointer text-xs font-medium">Show rejected text</summary>
              <p className="mt-1 whitespace-pre-wrap">{polished.text}</p>
            </details>
            <button type="button" onClick={() => setPolished(null)} className={secondary}>
              Dismiss
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-slate-50 p-3">
        <h3 className={label}>Facts used</h3>
        {record.facts.length ? (
          <ul className="mt-1 space-y-1 text-sm text-slate-700">
            {record.facts.map((f) => (
              <li key={f} className="flex gap-2">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="mt-0.5 size-4 shrink-0 text-emerald-600"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m4 10 4 4 8-8" />
                </svg>
                {f}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-slate-500">No shared facts in this draft.</p>
        )}
        <p className="mt-2 text-xs text-slate-500">Edits are yours. Keep it true.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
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
        <button type="button" onClick={reset} className={secondary}>
          Reset to template
        </button>
        {marked && record.status === 'sent' && (
          <span role="status" className="text-sm font-medium text-emerald-700">
            Marked as sent
          </span>
        )}
      </div>

      <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-[auto_1fr]">
        <label className="block space-y-1">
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
        <label className="block space-y-1">
          <span className={label}>Notes</span>
          <textarea
            rows={3}
            value={record.notes}
            onChange={(e) => edit({ notes: e.target.value })}
            className={field}
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={remove} className={`${secondary} text-rose-700`}>
          Delete
        </button>
      </div>
    </section>
  )
}
