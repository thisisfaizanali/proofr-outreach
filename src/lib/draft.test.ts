import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import lexiconJson from '../data/lexicon.json'
import startups from '../data/startups.json'
import type { Founder, Lexicon, Startup, UserProfile } from '../types'
import { draftEmail } from './draft'
import { extractProfile, findEntries } from './extract'
import { matchFounder, rankAll } from './match'
import type { Match } from './match'
import { emptyProfile } from './store'

const lexicon = lexiconJson as Lexicon

const founder: Founder = {
  id: 'f1',
  name: 'Kumar Siddhartha',
  title: 'Founder/CEO',
  bio: null,
  linkedin: null,
  education: ['IIT Delhi'],
  pastCompanies: ['Razorpay'],
  source: 'https://example.com',
}

const startup: Startup = {
  id: 'acme',
  name: 'Acme',
  website: null,
  domain: null,
  logo: null,
  oneLiner: 'Payments in Python',
  description: null,
  industry: 'Fintech',
  tags: ['Fintech', 'Payments'],
  city: 'Bengaluru, KA, IN',
  batch: 'Summer 2026',
  teamSize: 10,
  hiring: { role: 'Backend Engineer', location: 'Bengaluru', experience: '2+ years', postingAge: '3 days', listedRoles: 1 },
  selection: 'hiring-list',
  jobsUrl: '',
  ycUrl: '',
  founders: [founder],
}

const profile: UserProfile = {
  ...emptyProfile,
  name: 'Aarav Mehta',
  email: 'aarav@example.com',
  education: ['IIT Delhi'],
  companies: ['Razorpay'],
  interests: ['Fintech'],
  roles: ['Engineering'],
  cities: ['Bengaluru'],
  skills: ['Python', 'React', 'SQL', 'Go'],
  pitch: 'I built a UPI payments reconciliation tool used by 3 campus stores.',
}

const draftFor = (p: UserProfile, f: Partial<Founder> = {}, s: Partial<Startup> = {}) => {
  const m = matchFounder(p, { ...startup, ...s }, { ...founder, ...f }, lexicon)
  return { m, d: draftEmail(p, m) }
}

const words = (t: string) => t.split(/\s+/).filter(Boolean).length

// Every institution or company named in the body must come from the user's profile,
// the used facts, or the startup name. The pitch is the user's own text, so it is skipped.
function inventedNames(p: UserProfile, m: Match, body: string, facts: string[]): string[] {
  const scan = body.replace(p.pitch.trim(), '')
  const found = [...findEntries(scan, lexicon.institutions), ...findEntries(scan, lexicon.companies)]
  const fromFacts = [...findEntries(facts.join(' '), lexicon.institutions), ...findEntries(facts.join(' '), lexicon.companies)]
  const ok = new Set([...p.education, ...p.companies, ...fromFacts, m.startup.name])
  return found.filter((n) => !ok.has(n))
}

describe('draftEmail subject', () => {
  it('uses the school first', () => {
    expect(draftFor(profile).d.subject).toBe('Fellow IIT Delhi alum, interested in Acme')
  })
  it('then the company', () => {
    expect(draftFor(profile, { education: [] }).d.subject).toBe('Ex-Razorpay, interested in Acme')
  })
  it('then the role', () => {
    expect(draftFor(profile, { education: [], pastCompanies: [] }).d.subject).toBe(
      'Interested in the Backend Engineer role at Acme',
    )
  })
  it('then just the startup', () => {
    const p = { ...profile, roles: [] }
    expect(draftFor(p, { education: [], pastCompanies: [] }).d.subject).toBe('Interested in Acme')
  })
})

describe('draftEmail body', () => {
  const { d } = draftFor(profile)
  it('has the school, interest, role and skill sentences', () => {
    expect(d.body).toContain('Hi Kumar,')
    expect(d.body).toContain("I'm Aarav Mehta, and like you, I studied at IIT Delhi.")
    expect(d.body).toContain("I've been following Acme's work in Fintech.")
    expect(d.body).toContain("I saw you're hiring a Backend Engineer, which is the kind of role I'm looking for.")
    expect(d.body).toContain('Your work involves Python, which I have worked with.')
    expect(d.body).toContain(profile.pitch)
    expect(d.body).toContain('Would you be open to a quick 15-minute chat this week?')
    expect(d.body.endsWith('Thanks,\nAarav Mehta\naarav@example.com')).toBe(true)
  })
  it('is under 130 words', () => {
    expect(words(d.body)).toBeLessThan(130)
  })
  it('lists exactly the facts it used', () => {
    expect(d.facts).toEqual([
      'You both studied at IIT Delhi.',
      "You're interested in Fintech, and Acme works in Fintech.",
      'Acme is hiring a Backend Engineer.',
      "Acme's work involves Python, which is on your CV.",
    ])
  })
  it('falls back without matches, and uses skills when there is no pitch', () => {
    const p = { ...profile, pitch: '', interests: [], roles: [], education: [], companies: [] }
    const { d: x } = draftFor(p, {}, { oneLiner: 'Tools' })
    expect(x.body).toContain("I'm Aarav Mehta.")
    expect(x.body).toContain("I've been following what you're building at Acme.")
    expect(x.body).toContain("I've worked with Python, React and SQL.")
    expect(x.facts).toEqual([])
  })
  it('adds the headline as its own sentence', () => {
    const { d: x } = draftFor({ ...profile, headline: 'Backend engineer.' })
    expect(x.body).toContain('IIT Delhi. Backend engineer.')
  })
  it('uses reaching-out phrasing without a name', () => {
    const { d: x } = draftFor({ ...profile, name: '', email: '' })
    expect(x.body).toContain('Like you, I studied at IIT Delhi.')
    expect(x.body).not.toContain("I'm Aarav")
    expect(x.body.endsWith('Thanks')).toBe(true)
    const { d: y } = draftFor({ ...profile, name: '', education: [], companies: [] })
    expect(y.body).not.toContain('Like you')
  })
  it('leaves out the email line when unset', () => {
    expect(draftFor({ ...profile, email: '' }).d.body.endsWith('Thanks,\nAarav Mehta')).toBe(true)
  })
})

describe('guard: nothing invented', () => {
  it('names only profile or fact institutions and companies', () => {
    const { m, d } = draftFor(profile)
    expect(inventedNames(profile, m, d.body, d.facts)).toEqual([])
  })
  it('does not name the founder past employers the user did not share', () => {
    const { m, d } = draftFor({ ...profile, companies: [] }, { pastCompanies: ['Razorpay', 'Google'] })
    expect(d.body).not.toMatch(/Razorpay|Google/)
    expect(inventedNames(profile, m, d.body, d.facts)).toEqual([])
  })
})

describe('real data smoke test', () => {
  it('top 10 drafts for the sample CV are grounded and short', () => {
    const text = readFileSync(new URL('../data/sample-cv.txt', import.meta.url), 'utf8')
    const p: UserProfile = {
      ...emptyProfile,
      ...extractProfile(text, lexicon),
      interests: ['Fintech', 'AI'],
      roles: ['Engineering'],
      cities: ['Bengaluru'],
      pitch: 'I built a UPI payments reconciliation tool used by 3 campus stores.',
    }
    const top = rankAll(p, startups as Startup[], lexicon).slice(0, 10)
    expect(top).toHaveLength(10)
    for (const m of top) {
      const d = draftEmail(p, m)
      expect(inventedNames(p, m, d.body, d.facts), m.founder.name).toEqual([])
      expect(words(d.body), m.founder.name).toBeLessThan(130)
      expect(d.body).not.toContain('undefined')
    }
  })
})
