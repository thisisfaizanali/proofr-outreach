import lexiconJson from '../data/lexicon.json'
import sampleCv from '../data/sample-cv.txt?raw'
import { SAMPLE_EXTRAS } from '../data/sample-profile'
import startupsJson from '../data/startups.json'
import { draftEmail } from '../lib/draft'
import { extractProfile } from '../lib/extract'
import { matchLevel, rankAll, startupCities } from '../lib/match'
import type { ReasonKind } from '../lib/match'
import { emptyProfile } from '../lib/store'
import type { Lexicon, Startup } from '../types'
import PostmarkRing, { stampDate } from './PostmarkRing'
import Stamp from './Stamp'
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
    ...SAMPLE_EXTRAS,
  }
  const match = rankAll(profile, startups, lexicon)[0]
  const facts = [...match.reasons]
    .sort((a, b) => SHARED_FIRST.indexOf(a.kind) - SHARED_FIRST.indexOf(b.kind) || b.weight - a.weight)
    .filter((r) => SHARED_FIRST.includes(r.kind))
    .slice(0, 3)
    .map((r) => r.label)
  const paragraphs = draftEmail(profile, match).body.split(/\n\s*\n/).slice(0, 3)
  const { founder: f, startup: s } = match
  const first = f.name.trim().split(/\s+/)[0]
  const city = startupCities(s)[0] || s.city || ''
  return {
    facts,
    paragraphs,
    label: `${first} at ${s.name}`,
    founder: f.name,
    title: [f.title?.split('/')[0], s.name].filter(Boolean).join(', '),
    city,
    logo: s.logo,
    startup: s.name,
    postmark: [`${matchLevel(match.score)} match`, city, stampDate(new Date())].filter(Boolean).join('  '),
  }
})()

interface Props {
  onSample: () => void
  onUpload: () => void
}

export default function Hero({ onSample, onUpload }: Props) {
  return (
    <section aria-labelledby="hero-h" className="mb-20 grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:pt-6">
      <div>
        <h1 id="hero-h" className="display mb-6 text-[42px] leading-[1.04] tracking-[-0.025em] text-[#f3f6fa] lg:text-[66px] lg:leading-[1.02]">
          Write to founders you actually have something in common with.
        </h1>
        <p className="mb-8 max-w-[46ch] text-lg text-muted">
          Add your CV. We rank{' '}
          <b className="font-medium text-fg">
            {founderCount} founders at {startups.length} Indian startups
          </b>{' '}
          by what you share, then draft a short letter that only says true things.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" onClick={onSample} className="btn btn-post">
            Try a sample profile
          </button>
          <button type="button" onClick={onUpload} className="btn link px-0.5 text-fg">
            Upload your CV
          </button>
        </div>
        <p className="mt-6 text-[0.8125rem] text-muted">
          Free. No sign-up. Your data stays in this browser, and every test send goes to your own inbox.
        </p>
      </div>

      <div className="relative h-[390px] sm:h-[430px]">
        <div aria-hidden="true" className="hero-back absolute top-4 -bottom-3.5 left-11 right-0 rounded-sheet bg-aero-shade sm:-right-2.5" />
        <figure
          aria-label={`A real match from the sample profile: a letter to ${specimen.founder} at ${specimen.startup}`}
          className="hero-sheet absolute inset-0 m-0 sm:left-5"
        >
          <div className="hero-nudge sheet relative h-full px-5 pt-6 sm:px-[34px] sm:pt-[30px] [--hole:var(--color-aero)]">
            <div aria-hidden="true" className="airmail-edge absolute inset-x-0 top-0 rounded-t-sheet" />
            <div className="absolute right-4 top-5 origin-top-right max-sm:scale-[0.8] sm:right-[30px] sm:top-[26px]">
              <div className="hero-stamp">
                <Stamp src={specimen.logo} name={specimen.startup} size="lg" />
              </div>
              <PostmarkRing text={specimen.postmark} className="hero-press absolute -left-[62px] top-[34px] w-[150px] text-post-deep" />
            </div>

            <p className="mt-2 max-w-[calc(100%-120px)] font-serif text-[17px] leading-[1.35]">
              <span className="mb-1 block font-sans text-xs text-sheet-muted">To</span>
              {specimen.founder}
              <br />
              {specimen.title}
              <br />
              {specimen.city}
            </p>

            <div className="mt-6">
              <Threads
                left="You"
                rightLabel={specimen.label}
                founder={specimen.founder}
                facts={specimen.facts}
                animate
                delay={900}
                duration={600}
              />
            </div>

            <div className="hero-lines mt-[18px] max-h-24 overflow-hidden font-serif text-[17px] leading-8 [mask-image:linear-gradient(to_bottom,#000_45%,transparent)]">
              {specimen.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </div>
        </figure>
      </div>
    </section>
  )
}
