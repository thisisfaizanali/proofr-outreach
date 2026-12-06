import { useMemo, useState } from 'react'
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

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <header className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight">Proofr Outreach</h1>
          <p className="mt-1 text-slate-600">
            Cold emails to Indian startup founders, grounded in what you share.
          </p>
        </header>

        <nav aria-label="Steps" className="mb-6 flex gap-2 overflow-x-auto">
          {STEPS.map((s) => {
            const disabled = s.id !== 'background' && !ready
            const current = step === s.id
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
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
                className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
                  current
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                } disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200`}
              >
                {s.label}
              </button>
            )
          })}
        </nav>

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

        <footer className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-500">
          <p>
            Data: {startupCount} India-based YC startups and {founderCount} founders from public YC pages. Test mode:
            every email is addressed to you. Your profile and drafts stay in this browser.
          </p>
          <p className="mt-1 space-x-3">
            <a
              href={`${REPO}/blob/main/docs/methodology.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-700"
            >
              Methodology
            </a>
            <a href={REPO} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-700">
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
