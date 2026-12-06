import { useMemo, useState } from 'react'
import BackgroundStep from './components/BackgroundStep'
import PeopleStep from './components/PeopleStep'
import ProfileDrawer from './components/ProfileDrawer'
import emailsJson from './data/emails.json'
import lexiconJson from './data/lexicon.json'
import startupsJson from './data/startups.json'
import { rankAll } from './lib/match'
import { emptyProfile, usePersistentState } from './lib/store'
import type { EmailGuess, Lexicon, Startup, UserProfile } from './types'

const emails = emailsJson as EmailGuess[]

type Step = 'background' | 'people' | 'outreach'

const STEPS: { id: Step; label: string }[] = [
  { id: 'background', label: '1 Background' },
  { id: 'people', label: '2 People' },
  { id: 'outreach', label: '3 Outreach' },
]

function ComingNext({ title }: { title: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">Coming next.</p>
    </section>
  )
}

function App() {
  const [step, setStep] = useState<Step>('background')
  const [profile, setProfile] = usePersistentState<UserProfile>('proofr.profile.v1', emptyProfile)
  const [openId, setOpenId] = useState<string | null>(null)
  const matches = useMemo(
    () => rankAll(profile, startupsJson as Startup[], lexiconJson as Lexicon),
    [profile],
  )
  const open = openId ? matches.find((m) => m.founder.id === openId) : undefined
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
                onClick={() => setStep(s.id)}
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
          />
        )}
        {step === 'people' && <PeopleStep profile={profile} onOpen={setOpenId} />}
        {step === 'outreach' && <ComingNext title="3 Outreach" />}
      </div>
      {open && (
        <ProfileDrawer
          match={open}
          email={emails.find((e) => e.founderId === open.founder.id)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

export default App
