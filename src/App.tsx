import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import BackgroundStep from './components/BackgroundStep'
import OutreachStep from './components/OutreachStep'
import PeopleStep from './components/PeopleStep'
import ProfileDrawer from './components/ProfileDrawer'
import SyncStatus from './components/SyncStatus'
import emailsJson from './data/emails.json'
import lexiconJson from './data/lexicon.json'
import startupsJson from './data/startups.json'
import { draftEmail } from './lib/draft'
import { rankAll } from './lib/match'
import { newRecord, OUTREACH_KEY } from './lib/outreach'
import type { OutreachRecord } from './lib/outreach'
import { emptyProfile, usePersistentState } from './lib/store'
import { useCloudSync } from './lib/sync'
import type { EmailGuess, Lexicon, Startup, UserProfile } from './types'

const emails = emailsJson as EmailGuess[]

const startupCount = startupsJson.length
const founderCount = (startupsJson as Startup[]).reduce((n, s) => n + s.founders.length, 0)
const REPO = 'https://github.com/thisisfaizanali/proofr-outreach'

type Step = 'background' | 'people' | 'outreach'

const STEPS: { id: Step; label: string }[] = [
  { id: 'background', label: 'Your profile' },
  { id: 'people', label: 'Matches' },
  { id: 'outreach', label: 'Outreach' },
]

function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 26 26" className="size-[26px] shrink-0">
      <circle cx="13" cy="13" r="11.5" fill="none" stroke="var(--color-post)" strokeWidth="1.6" />
      <circle cx="13" cy="13" r="7.5" fill="none" stroke="var(--color-post)" strokeWidth="1" />
      <text x="13" y="16.6" textAnchor="middle" fontFamily="Newsreader, serif" fontSize="11" fill="var(--color-fg)">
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
  const sync = useCloudSync(profile, setProfile, records, setRecords)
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

  const counts: Partial<Record<Step, number>> = ready
    ? {
        people: matches.filter((m) => m.score > 0).length,
        outreach: Object.values(records).filter((r) => r.status !== 'closed').length,
      }
    : {}

  // One short post-red rule under the active tab, slid into place by transform.
  const navRef = useRef<HTMLElement>(null)
  const [rule, setRule] = useState<number | null>(null)
  useLayoutEffect(() => {
    const place = () => {
      const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
      setRule(el ? el.offsetLeft + 8 : null)
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [step, counts.people, counts.outreach])

  return (
    <div className="min-h-screen font-sans text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-ground/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:h-[72px] sm:px-7 sm:py-0">
          <div className="flex items-center justify-between gap-x-8 gap-y-1 max-sm:w-full">
            <p className="flex items-center gap-2.5 text-[1.0625rem] font-bold tracking-[-0.01em]">
              <Mark />
              Proofr Outreach
            </p>
            <SyncStatus status={sync.status} token={sync.token} />
          </div>

          <nav ref={navRef} aria-label="Sections" className="relative -mx-2 flex items-center gap-1 sm:mx-0">
            {STEPS.map((s) => {
              const disabled = s.id !== 'background' && !ready
              const current = step === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={disabled}
                  aria-current={current ? 'page' : undefined}
                  onClick={() => {
                    if (
                      dirty &&
                      s.id !== step &&
                      !window.confirm('You have unsaved changes in Your profile. Leave without saving?')
                    )
                      return
                    setStep(s.id)
                  }}
                  className={`whitespace-nowrap rounded-[3px] px-2 pb-2.5 pt-2 text-[0.9375rem] transition-colors ${
                    current ? 'font-semibold text-fg' : 'text-muted hover:text-fg'
                  } disabled:cursor-not-allowed disabled:text-muted/45`}
                >
                  {s.label}
                  {counts[s.id] !== undefined && (
                    <span className={`ml-1.5 font-normal tabular-nums ${current ? 'text-muted' : 'text-muted/70'}`}>
                      {counts[s.id]}
                    </span>
                  )}
                </button>
              )
            })}
            {rule !== null && (
              <span
                aria-hidden="true"
                style={{ transform: `translateX(${rule}px)` }}
                className="pointer-events-none absolute bottom-1 left-0 h-[2px] w-5 bg-post transition-transform duration-200 ease-out motion-reduce:transition-none"
              />
            )}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-[1180px] px-4 pb-10 pt-8 sm:px-7 sm:pt-12">
        <main key={step} className="step-in">
        {step === 'background' && (
          <BackgroundStep
            key={sync.version}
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
        </main>

        <footer className="mt-20 border-t border-line pt-5 text-[0.8125rem] text-muted">
          <p>
            Data: {startupCount} India-based YC startups and {founderCount} founders from public YC pages. Test mode:
            every email is addressed to you. Your profile and drafts stay in this browser.
          </p>
          <p className="mt-1 space-x-4">
            <a
              href={`${REPO}/blob/main/docs/methodology.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="link hover:text-fg"
            >
              Methodology
            </a>
            <a href={REPO} target="_blank" rel="noopener noreferrer" className="link hover:text-fg">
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
          canRecheck={sync.status !== 'local'}
          onDraft={() => onDraft(open.founder.id)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

export default App
