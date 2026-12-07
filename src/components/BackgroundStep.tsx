import { useEffect, useRef, useState } from 'react'
import lexiconJson from '../data/lexicon.json'
import sampleCv from '../data/sample-cv.txt?raw'
import { SAMPLE_EXTRAS } from '../data/sample-profile'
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

const inputCls = 'field'
const labelCls = 'mb-1.5 block text-[0.875rem] font-medium'
const groupCls = 'border-t border-line pt-5 text-[1.0625rem] font-semibold'
const panelCls = 'panel p-5 sm:p-7'
const secondaryBtn = 'btn btn-outline px-4 py-2.5'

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

  const ingest = (text: string, extras?: typeof SAMPLE_EXTRAS) => {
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
      ...(extras && {
        headline: f.headline || extras.headline,
        pitch: f.pitch || extras.pitch,
        interests: union(f.interests, extras.interests),
        roles: union(f.roles, extras.roles),
        cities: union(f.cities, extras.cities),
      }),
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
    <div className="space-y-8">
      {showHero ? (
        <Hero
          onSample={() => {
            ingest(sampleCv, SAMPLE_EXTRAS)
            scrollTo(profileRef.current)
          }}
          onUpload={() => {
            scrollTo(dropRef.current)
            fileRef.current?.focus({ preventScroll: true })
          }}
        />
      ) : (
        <div>
          <h1 className="display text-[30px] leading-[1.08] sm:text-[40px]">Your background</h1>
          <p className="mt-2 max-w-[60ch] text-muted">
            Your CV and preferences decide who you match. Everything stays in this browser.
          </p>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className={`${panelCls} lg:sticky lg:top-24 lg:col-span-5`} aria-labelledby="src-h">
          <h2 id="src-h" className="display text-[1.625rem]">
            Start from your CV
          </h2>
          <p className="mt-1.5 text-muted">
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
            className={`relative mt-6 flex cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed px-4 pb-8 pt-10 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-post ${
              dragging ? 'border-post bg-post/10' : 'border-line-strong bg-ground/50 hover:border-muted'
            }`}
          >
            <span aria-hidden="true" className="airmail-edge absolute inset-x-0 top-0 h-1.5 opacity-80" />
            <svg aria-hidden="true" viewBox="0 0 56 40" className="mb-2 h-10 w-14 text-muted" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
              <rect x="1.5" y="1.5" width="53" height="37" rx="2.5" />
              <path d="m2.5 3 25.5 19L53.5 3M2.5 37.5l19-15M53.5 37.5l-19-15" />
              <rect x="42" y="6" width="8" height="9.5" className="text-post" stroke="currentColor" strokeDasharray="1.5 1.2" />
            </svg>
            <span className="font-semibold">{busy ? 'Reading file...' : 'Drop your CV here or choose a file'}</span>
            <span className="text-[0.8125rem] text-muted">PDF or text</span>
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

          <div className="mt-5">
            <label htmlFor="cv-text" className={labelCls}>
              Paste CV text
            </label>
            <textarea
              id="cv-text"
              rows={5}
              value={form.cvText}
              onChange={(e) => set('cvText', e.target.value)}
              className={inputCls}
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" disabled={!form.cvText.trim()} onClick={() => ingest(form.cvText)} className={`${secondaryBtn} disabled:opacity-40`}>
                Extract from text
              </button>
              <button type="button" onClick={() => ingest(sampleCv, SAMPLE_EXTRAS)} className={secondaryBtn}>
                Use sample profile
              </button>
            </div>
          </div>

          {feedback && (
            <p role="status" className={`mt-4 font-medium ${feedback.ok ? 'text-green' : 'text-post-soft'}`}>
              {feedback.msg}
            </p>
          )}
        </section>

        <section ref={profileRef} className={`${panelCls} space-y-8 lg:col-span-7`} aria-labelledby="prof-h">
          <h2 id="prof-h" className="display text-[1.625rem]">
            Your profile
          </h2>

          <div className="space-y-4">
            <h3 className={groupCls}>About you</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="p-name" className={labelCls}>
                  Name
                </label>
                <input id="p-name" value={form.name} onChange={(e) => set('name', e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="p-email" className={labelCls}>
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
              <label htmlFor="p-headline" className={labelCls}>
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
          </div>

          <div className="space-y-4">
            <h3 className={groupCls}>What you bring</h3>
            <ChipInput label="Education" values={form.education} onChange={(v) => set('education', v)} suggestions={names('institutions')} />
            <div>
              <ChipInput label="Companies" values={form.companies} onChange={(v) => set('companies', v)} suggestions={names('companies')} />
              <p className="mt-1.5 text-[0.8125rem] text-muted">
                Only companies under your Experience heading. Remove any that are wrong.
              </p>
            </div>
            <ChipInput label="Skills" values={form.skills} onChange={(v) => set('skills', v)} suggestions={names('skills')} />
          </div>

          <div className="space-y-4">
            <h3 className={groupCls}>What you want</h3>
            <fieldset>
              <legend className={labelCls}>Interests</legend>
              <div className="flex flex-wrap gap-2">
                {topTags.map((t) => (
                  <Chip key={t} label={t} active={form.interests.includes(t)} onToggle={() => flip('interests', t)} />
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={labelCls}>Roles you want</legend>
              <div className="flex flex-wrap gap-2">
                {ROLES.map((r) => (
                  <Chip key={r} label={r} active={form.roles.includes(r)} onToggle={() => flip('roles', r)} />
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={labelCls}>Cities</legend>
              <div className="flex flex-wrap gap-2">
                {CITIES.map((c) => c.name).map((c) => (
                  <Chip key={c} label={c} active={form.cities.includes(c)} onToggle={() => flip('cities', c)} />
                ))}
              </div>
            </fieldset>
          </div>

          <div className="space-y-4">
            <h3 className={groupCls}>In your words</h3>
            <div>
              <label htmlFor="p-pitch" className={labelCls}>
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
              <p className="mt-1 text-right text-[0.8125rem] tabular-nums text-muted">
                {form.pitch.length}/{PITCH_MAX}
              </p>
            </div>
          </div>

          <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-panel border-t border-line bg-raised/95 px-5 py-3 backdrop-blur-md sm:-mx-7 sm:-mb-7 sm:px-7 md:static md:mx-0 md:mb-0 md:bg-transparent md:p-0 md:pt-6 md:backdrop-blur-none">
            <button type="button" onClick={() => onSave(form)} className="btn btn-post">
              Save and see matches
            </button>
            {!isSaved && (
              <span role="status" className="font-medium text-amber">
                Unsaved changes
              </span>
            )}
            {isSaved && JSON.stringify(saved) !== JSON.stringify(emptyProfile) && (
              <span role="status" className="font-medium text-green">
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
              className="link ml-auto text-muted hover:text-fg"
            >
              Clear profile
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
