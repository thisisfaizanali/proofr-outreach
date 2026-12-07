import { useEffect, useRef, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import sampleCv from '../data/sample-cv.txt?raw'
import startups from '../data/startups.json'
import { extractProfile } from '../lib/extract'
import { CITIES } from '../lib/match'
import { emptyProfile } from '../lib/store'
import type { Lexicon, Startup, UserProfile } from '../types'
import Chip from './Chip'
import ChipInput from './ChipInput'
import Hero from './Hero'

const lexicon = lexiconJson as Lexicon
const names = (k: keyof Lexicon) => lexicon[k].map((e) => e.name)

const topTags = (() => {
  const count = new Map<string, number>()
  for (const s of startups as Startup[]) for (const t of s.tags) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([t]) => t)
})()

const ROLES = [
  'Engineering',
  'Product',
  'Design',
  'Data / ML',
  'Growth / Marketing',
  'Sales / BD',
  'Operations',
  "Founder's Office",
]

const PITCH_MAX = 280

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))]
const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v]

interface Props {
  saved: UserProfile
  onSave: (p: UserProfile) => void
  onClear: () => void
  onDirtyChange: (dirty: boolean) => void
}

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600'
const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6'

export default function BackgroundStep({ saved, onSave, onClear, onDirtyChange }: Props) {
  const [form, setForm] = useState<UserProfile>(saved)
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dropRef = useRef<HTMLLabelElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const profileRef = useRef<HTMLElement>(null)

  const set = <K extends keyof UserProfile>(k: K, v: UserProfile[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const flip = (k: 'interests' | 'roles' | 'cities', v: string) =>
    setForm((f) => ({ ...f, [k]: toggle(f[k], v) }))

  const ingest = (text: string) => {
    const x = extractProfile(text, lexicon)
    const facts =
      Number(!!x.name) + Number(!!x.email) + x.education.length + x.companies.length + x.skills.length
    setForm((f) => ({
      ...f,
      cvText: text,
      name: f.name || x.name,
      email: f.email || x.email,
      education: union(f.education, x.education),
      companies: union(f.companies, x.companies),
      skills: union(f.skills, x.skills),
    }))
    setFeedback(
      facts > 0
        ? { ok: true, msg: `Extracted ${facts} facts. Review them below.` }
        : { ok: false, msg: 'Extracted 0 facts. Add your details below by hand.' },
    )
  }

  const readFile = async (file: File) => {
    setBusy(true)
    setFeedback(null)
    try {
      if (/\.pdf$/i.test(file.name)) {
        const { pdfToText } = await import('../lib/pdf')
        ingest(await pdfToText(file))
      } else if (/\.txt$/i.test(file.name)) {
        ingest(await file.text())
      } else {
        setFeedback({ ok: false, msg: 'Please choose a .pdf or .txt file.' })
      }
    } catch {
      setFeedback({
        ok: false,
        msg: 'Could not read that file. Paste your CV text below instead.',
      })
    } finally {
      setBusy(false)
    }
  }

  const isSaved = JSON.stringify(form) === JSON.stringify(saved)
  const showHero = JSON.stringify(saved) === JSON.stringify(emptyProfile)

  const scrollTo = (el: HTMLElement | null) =>
    el?.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })

  useEffect(() => {
    onDirtyChange(!isSaved)
    return () => onDirtyChange(false)
  }, [isSaved, onDirtyChange])

  return (
    <div className="space-y-6">
      {showHero && (
        <Hero
          onSample={() => {
            ingest(sampleCv)
            scrollTo(profileRef.current)
          }}
          onUpload={() => {
            scrollTo(dropRef.current)
            fileRef.current?.focus({ preventScroll: true })
          }}
        />
      )}
      <section className={cardCls} aria-labelledby="src-h">
        <h2 id="src-h" className="text-lg font-semibold text-slate-900">
          Start from your CV
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Upload a PDF or text file, paste the text, or try a sample. Everything stays in your browser.
        </p>

        <label
          ref={dropRef}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            const f = e.dataTransfer.files[0]
            if (f) void readFile(f)
          }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm focus-within:ring-2 focus-within:ring-indigo-600 ${
            dragging ? 'border-indigo-600 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400'
          }`}
        >
          <span className="font-medium text-slate-800">
            {busy ? 'Reading file...' : 'Drop your CV here or click to browse'}
          </span>
          <span className="text-slate-500">.pdf or .txt</span>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void readFile(f)
              e.target.value = ''
            }}
          />
        </label>

        <div className="mt-4">
          <label htmlFor="cv-text" className="mb-1 block text-sm font-medium text-slate-700">
            Paste CV text
          </label>
          <textarea
            id="cv-text"
            rows={4}
            value={form.cvText}
            onChange={(e) => set('cvText', e.target.value)}
            className={inputCls}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!form.cvText.trim()}
              onClick={() => ingest(form.cvText)}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:opacity-40"
            >
              Extract from text
            </button>
            <button
              type="button"
              onClick={() => ingest(sampleCv)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              Use sample profile
            </button>
          </div>
        </div>

        {feedback && (
          <p
            role="status"
            className={`mt-3 text-sm ${feedback.ok ? 'text-emerald-700' : 'text-red-700'}`}
          >
            {feedback.msg}
          </p>
        )}
      </section>

      <section ref={profileRef} className={`${cardCls} space-y-5`} aria-labelledby="prof-h">
        <h2 id="prof-h" className="text-lg font-semibold text-slate-900">
          Your profile
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="p-name" className="mb-1 block text-sm font-medium text-slate-700">
              Name
            </label>
            <input id="p-name" value={form.name} onChange={(e) => set('name', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="p-email" className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="p-email"
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label htmlFor="p-headline" className="mb-1 block text-sm font-medium text-slate-700">
            Headline
          </label>
          <input
            id="p-headline"
            value={form.headline}
            placeholder="e.g. Final-year CS student who builds payments tooling"
            onChange={(e) => set('headline', e.target.value)}
            className={inputCls}
          />
        </div>

        <ChipInput label="Education" values={form.education} onChange={(v) => set('education', v)} suggestions={names('institutions')} />
        <ChipInput label="Companies" values={form.companies} onChange={(v) => set('companies', v)} suggestions={names('companies')} />
        <ChipInput label="Skills" values={form.skills} onChange={(v) => set('skills', v)} suggestions={names('skills')} />

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">Interests</legend>
          <div className="flex flex-wrap gap-2">
            {topTags.map((t) => (
              <Chip key={t} label={t} active={form.interests.includes(t)} onToggle={() => flip('interests', t)} />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">Roles you want</legend>
          <div className="flex flex-wrap gap-2">
            {ROLES.map((r) => (
              <Chip key={r} label={r} active={form.roles.includes(r)} onToggle={() => flip('roles', r)} />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">Cities</legend>
          <div className="flex flex-wrap gap-2">
            {CITIES.map((c) => c.name).map((c) => (
              <Chip key={c} label={c} active={form.cities.includes(c)} onToggle={() => flip('cities', c)} />
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="p-pitch" className="mb-1 block text-sm font-medium text-slate-700">
            One line about you that a founder should know
          </label>
          <textarea
            id="p-pitch"
            rows={2}
            maxLength={PITCH_MAX}
            value={form.pitch}
            onChange={(e) => set('pitch', e.target.value)}
            className={inputCls}
          />
          <p className="mt-1 text-right text-xs text-slate-500">
            {form.pitch.length}/{PITCH_MAX}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={() => onSave(form)}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            Save and find people
          </button>
          {!isSaved && (
            <span role="status" className="text-sm text-amber-700">
              Unsaved changes
            </span>
          )}
          {isSaved && JSON.stringify(saved) !== JSON.stringify(emptyProfile) && (
            <span role="status" className="text-sm text-emerald-700">
              Saved
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Clear your saved profile? This cannot be undone.')) {
                onClear()
                setForm(emptyProfile)
                setFeedback(null)
              }
            }}
            className="ml-auto text-sm text-slate-600 underline hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            Clear profile
          </button>
        </div>
      </section>
    </div>
  )
}
