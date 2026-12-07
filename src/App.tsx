import { Fragment, useEffect, useMemo, useState } from 'react'
import BackgroundStep from './components/BackgroundStep'
import OutreachStep from './components/OutreachStep'
import PeopleStep from './components/PeopleStep'
import ProfileDrawer from './components/ProfileDrawer'
import emailsJson from './data/emails.json'
import lexiconJson from './data/lexicon.json'
import startupsJson from './data/startups.json'
import { draftEmail } from './lib/draft'
import { rankAll } from './lib/match'
import { newRecord, OUTREACH_KEY } from './lib/outreach'
import type { OutreachRecord } from './lib/outreach'
import { emptyProfile, usePersistentState } from './lib/store'
import type { EmailGuess, Lexicon, Startup, UserProfile } from './types'

const emails = emailsJson as EmailGuess[]

const startupCount = startupsJson.length
const founderCount = (startupsJson as Startup[]).reduce((n, s) => n + s.founders.length, 0)
const REPO = 'https://github.com/thisisfaizanali/proofr-outreach'

type Step = 'background' | 'people' | 'outreach'

const STEPS: { id: Step; label: string }[] = [
  { id: 'background', label: '1 Background' },
  { id: 'people', label: '2 People' },
  { id: 'outreach', label: '3 Outreach' },
]

function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0">
      <circle cx="10" cy="10" r="8.6" fill="none" stroke="var(--color-post)" strokeWidth="1.6" />
      <text x="10" y="14.2" textAnchor="middle" fontFamily="Schibsted Grotesk, sans-serif" fontSize="11.5" fontWeight="800" fill="var(--color-post)">
        P
      </text>
    </svg>
  )
}

function App() {
  const [step, setStep] = useState<Step>('background')
  const [dirty, setDirty] = useState(false)
  const [profile, setProfile] = usePersistentState<UserProfile>('proofr.profile.v1', emptyProfile)
  const [openId, setOpenId] = useState<string | null>(null)
  const [records, setRecords] = usePersistentState<Record<string, OutreachRecord>>(OUTREACH_KEY, {})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const matches = useMemo(
    () => rankAll(profile, startupsJson as Startup[], lexiconJson as Lexicon),
    [profile],
  )
  const open = openId ? matches.find((m) => m.founder.id === openId) : undefined
  const onDraft = (founderId: string) => {
    const m = matches.find((x) => x.founder.id === founderId)
    if (!m) return
    setRecords((r) => (r[founderId] ? r : { ...r, [founderId]: newRecord(m, draftEmail(profile, m), new Date()) }))
    setSelectedId(founderId)
    setOpenId(null)
    setStep('outreach')
  }
  const ready = profile.education.length + profile.companies.length + profile.skills.length > 0

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  const stepIndex = STEPS.findIndex((s) => s.id === step)

  return (
    <div className="min-h-screen bg-paper font-sans text-ink">
      <header className="sticky top-0 z-30 border-b border-rule bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <p className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <Mark />
            Proofr Outreach
          </p>

          <nav aria-label="Steps" className="flex w-full items-center sm:w-auto">
            {STEPS.map((s, i) => {
              const disabled = s.id !== 'background' && !ready
              const current = step === s.id
              const done = i < stepIndex
              return (
                <Fragment key={s.id}>
                  {i > 0 && <span aria-hidden="true" className="mx-2 h-px min-w-3 flex-1 bg-rule sm:mx-3 sm:w-8 sm:flex-none" />}
                  <button
                    type="button"
                    disabled={disabled}
                    aria-disabled={disabled || undefined}
                    aria-current={current ? 'step' : undefined}
                    onClick={() => {
                      if (
                        dirty &&
                        s.id !== step &&
                        !window.confirm('You have unsaved changes in Background. Leave without saving?')
                      )
                        return
                      setStep(s.id)
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-chip border-b-2 px-1 py-1.5 text-[0.8125rem] sm:text-[0.9375rem] ${
                      current
                        ? 'border-post font-bold text-ink'
                        : done
                          ? 'border-transparent font-medium text-ink hover:border-rule'
                          : 'border-transparent font-medium text-graphite hover:text-ink'
                    } disabled:cursor-not-allowed disabled:text-graphite/50 disabled:hover:text-graphite/50`}
                  >
                    {s.label}
                    {done && (
                      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m4 10 4 4 8-8" />
                      </svg>
                    )}
                  </button>
                </Fragment>
              )
            })}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
        {step === 'background' && (
          <BackgroundStep
            saved={profile}
            onSave={(p) => {
              setProfile(p)
              setStep('people')
            }}
            onClear={() => setProfile(emptyProfile)}
            onDirtyChange={setDirty}
          />
        )}
        {step === 'people' && <PeopleStep profile={profile} records={records} onOpen={setOpenId} />}
        {step === 'outreach' && (
          <OutreachStep
            profile={profile}
            matches={matches}
            records={records}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={(r) => setRecords((all) => ({ ...all, [r.founderId]: r }))}
            onDelete={(id) =>
              setRecords((all) => {
                const { [id]: _gone, ...rest } = all
                return rest
              })
            }
            onGoPeople={() => setStep('people')}
          />
        )}

        <footer className="mt-16 border-t border-rule pt-4 text-[0.8125rem] text-graphite">
          <p>
            Data: {startupCount} India-based YC startups and {founderCount} founders from public YC pages. Test mode:
            every email is addressed to you. Your profile and drafts stay in this browser.
          </p>
          <p className="mt-1 space-x-4">
            <a
              href={`${REPO}/blob/main/docs/methodology.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-ink"
            >
              Methodology
            </a>
            <a href={REPO} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">
              Source
            </a>
          </p>
        </footer>
      </div>
      {open && (
        <ProfileDrawer
          match={open}
          email={emails.find((e) => e.founderId === open.founder.id)}
          hasDraft={Boolean(records[open.founder.id])}
          onDraft={() => onDraft(open.founder.id)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

export default App
