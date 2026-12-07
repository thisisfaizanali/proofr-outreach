import lexiconJson from '../data/lexicon.json'
import sampleCv from '../data/sample-cv.txt?raw'
import startupsJson from '../data/startups.json'
import { draftEmail } from '../lib/draft'
import { extractProfile } from '../lib/extract'
import { rankAll } from '../lib/match'
import type { ReasonKind } from '../lib/match'
import { emptyProfile } from '../lib/store'
import type { Lexicon, Startup } from '../types'
import Threads from './Threads'

const startups = startupsJson as Startup[]
const founderCount = startups.reduce((n, s) => n + s.founders.length, 0)

const SHARED_FIRST: ReasonKind[] = ['school', 'company', 'interest', 'city']

// The specimen is a real result: the top match for the sample CV, computed once at load.
const specimen = (() => {
  const lexicon = lexiconJson as Lexicon
  const profile = {
    ...emptyProfile,
    ...extractProfile(sampleCv, lexicon),
    interests: ['AI', 'Fintech'],
    roles: ['Engineering'],
    cities: ['Bengaluru'],
  }
  const match = rankAll(profile, startups, lexicon)[0]
  const facts = [...match.reasons]
    .sort((a, b) => SHARED_FIRST.indexOf(a.kind) - SHARED_FIRST.indexOf(b.kind) || b.weight - a.weight)
    .filter((r) => SHARED_FIRST.includes(r.kind))
    .slice(0, 3)
    .map((r) => r.label)
  const paragraphs = draftEmail(profile, match).body.split(/\n\s*\n/).slice(0, 3)
  const first = match.founder.name.trim().split(/\s+/)[0]
  return { facts, paragraphs, label: `${first} at ${match.startup.name}`, logo: match.startup.logo }
})()

interface Props {
  onSample: () => void
  onUpload: () => void
}

export default function Hero({ onSample, onUpload }: Props) {
  return (
    <section aria-labelledby="hero-h" className="mb-12 grid items-center gap-10 lg:mb-16 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-6">
        <h1 id="hero-h" className="text-[2.25rem] font-extrabold leading-[1.05] lg:text-[3.5rem]">
          Write to founders you actually have something in common with.
        </h1>
        <p className="mt-5 max-w-[52ch] text-[1.0625rem] text-graphite">
          Add your CV. We rank {founderCount} founders at {startups.length} Indian startups by what you share, then
          draft a short email that only says true things. Every send in this demo goes to your own inbox.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onSample}
            className="rounded-chip bg-post px-5 py-2.5 font-semibold text-white hover:bg-post-dark"
          >
            Try a sample profile
          </button>
          <button
            type="button"
            onClick={onUpload}
            className="rounded-chip border border-ink px-5 py-2.5 font-semibold text-ink hover:bg-sheet"
          >
            Upload your CV
          </button>
        </div>
        <p className="mt-4 text-[0.8125rem] text-graphite">Free. No sign-up. Your data stays in this browser.</p>
      </div>

      <div className="relative lg:col-span-6 lg:pr-3 lg:pb-3">
        <div aria-hidden="true" className="absolute inset-0 hidden translate-x-[10px] translate-y-[10px] rounded-panel border border-rule bg-sheet lg:block lg:-rotate-[1.5deg]" />
        <figure className="relative m-0 rounded-panel border border-rule bg-sheet p-5 shadow-float sm:p-7 lg:-rotate-[1.5deg]">
          <figcaption className="mb-4 text-[0.8125rem] font-semibold text-graphite">
            A real match from the sample profile
          </figcaption>
          <Threads left="You" rightLabel={specimen.label} rightLogo={specimen.logo} facts={specimen.facts} animate />
          <div className="relative mt-5 max-h-[8.5rem] overflow-hidden font-serif text-[1.0625rem] leading-[1.65]">
            {specimen.paragraphs.map((p) => (
              <p key={p} className="mb-3">
                {p}
              </p>
            ))}
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-sheet to-sheet/0" />
          </div>
        </figure>
      </div>
    </section>
  )
}
