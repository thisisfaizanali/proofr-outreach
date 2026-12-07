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
const groupCls = 'font-serif text-[1.375rem] leading-tight tracking-[-0.01em]'
const sectionCls = 'space-y-4 border-t border-line pt-7'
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
          <h1 className="display text-[30px] leading-[1.08] sm:text-[40px]">Your profile</h1>
          <p className="mt-2 max-w-[60ch] text-muted">
            Your CV and preferences decide who you match. Everything stays in this browser.
          </p>
        </div>
      )}

      <div className="grid items-start gap-x-14 gap-y-12 lg:grid-cols-12">
        <section className="lg:sticky lg:top-24 lg:col-span-5" aria-labelledby="src-h">
          <h2 id="src-h" className="display text-[1.625rem]">
            Start from your CV
          </h2>
          <p className="mt-1.5 text-muted">
            Upload a PDF or text file, paste the text, or try a sample.
          </p>

          <label
            ref={dropRef}
            data-open={dragging || undefined}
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
            className="envelope mt-16 block cursor-pointer focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-post"
          >
            <span className="envelope-body flex min-h-44 flex-col items-center justify-end gap-0.5 px-4 pb-6 pt-24 text-center">
              <span aria-hidden="true" className="envelope-flap" />
              <span aria-hidden="true" className="absolute right-3 top-3 z-10 grid h-11 w-9 place-items-center rounded-[2px] border border-dashed border-post/70 font-serif text-[0.8125rem] text-post-deep">
                CV
              </span>
              <span className="relative font-semibold">
                {busy ? 'Reading your CV...' : dragging ? 'Let go to drop it in' : 'Drop your CV here or choose a file'}
              </span>
              <span className="relative text-[0.8125rem] text-sheet-muted">PDF or text</span>
            </span>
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

          <div className="mt-7">
            <label htmlFor="cv-text" className={labelCls}>
              Or paste the text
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

        <section ref={profileRef} className="space-y-10 lg:col-span-7" aria-label="Your details">
          <div className="space-y-4">
            <h2 className={groupCls}>About you</h2>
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

          <div className={sectionCls}>
            <h2 className={groupCls}>What you bring</h2>
            <ChipInput label="Education" values={form.education} onChange={(v) => set('education', v)} suggestions={names('institutions')} />
            <div>
              <ChipInput label="Companies" values={form.companies} onChange={(v) => set('companies', v)} suggestions={names('companies')} />
              <p className="mt-1.5 text-[0.8125rem] text-muted">
                Only companies under your Experience heading. Remove any that are wrong.
              </p>
            </div>
            <ChipInput label="Skills" values={form.skills} onChange={(v) => set('skills', v)} suggestions={names('skills')} />
          </div>

          <div className={sectionCls}>
            <h2 className={groupCls}>What you want</h2>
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

          <div className={sectionCls}>
            <h2 className={groupCls}>In your words</h2>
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

          <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-ground/95 px-4 py-3 backdrop-blur-md md:static md:mx-0 md:bg-transparent md:px-0 md:pt-7 md:backdrop-blur-none">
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
