import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import lexiconJson from '../data/lexicon.json'
import startups from '../data/startups.json'
import type { Founder, Lexicon, Startup, UserProfile } from '../types'
import { extractProfile } from './extract'
import { emptyProfile } from './store'
import { cleanRole, matchFounder, matchLevel, possessive, rankAll, startupCities, threadCounts, withArticle } from './match'
import type { Match, Reason } from './match'

const lexicon = lexiconJson as Lexicon

const founder = (id: string, name: string, over: Partial<Founder> = {}): Founder => ({
  id,
  name,
  title: 'Founder/CEO',
  bio: null,
  linkedin: null,
  education: [],
  pastCompanies: [],
  source: 'https://example.com',
  ...over,
})

const startup = (over: Partial<Startup> = {}): Startup => ({
  id: 'acme',
  name: 'Acme',
  website: null,
  domain: null,
  logo: null,
  oneLiner: 'Payments in Python',
  description: null,
  industry: 'Fintech',
  tags: ['Fintech', 'Payments'],
  city: 'San Francisco, CA, USA',
  batch: 'Summer 2026',
  teamSize: 10,
  hiring: {
    role: 'Backend Engineer',
    location: 'Bengaluru',
    experience: '2+ years',
    postingAge: '3 days',
    listedRoles: 1,
  },
  selection: 'hiring-list',
  jobsUrl: '',
  ycUrl: '',
  founders: [],
  ...over,
})

const profile: UserProfile = {
  ...emptyProfile,
  education: ['IIT Delhi'],
  companies: ['Razorpay'],
  interests: ['Fintech'],
  roles: ['Engineering'],
  cities: ['Bengaluru'],
  skills: ['Python'],
}

const strong = founder('a', 'Asha', { education: ['IIT Delhi'], pastCompanies: ['Razorpay'] })

describe('matchFounder', () => {
  const m = matchFounder(profile, startup(), strong, lexicon)
  const by = (k: string) => m.reasons.find((r) => r.kind === k)

  it('scores every rule with its weight and fact', () => {
    expect(by('school')).toMatchObject({ weight: 30, label: 'IIT Delhi', fact: 'You both studied at IIT Delhi.' })
    expect(by('company')).toMatchObject({ weight: 25, fact: 'You both worked at Razorpay.' })
    expect(by('interest')).toMatchObject({
      weight: 8,
      fact: "You're interested in Fintech, and Acme works in Fintech.",
    })
    expect(by('skill')).toMatchObject({ weight: 4, fact: "Acme's work involves Python, which is on your CV." })
    expect(by('role')).toMatchObject({ weight: 10, fact: 'Acme is hiring a Backend Engineer.' })
    expect(by('city')).toMatchObject({ weight: 6, fact: 'Acme hires in Bengaluru, where you want to work.' })
    expect(by('hiring')).toMatchObject({
      weight: 5,
      fact: 'Acme had an open Backend Engineer role on YC as of 3 Nov 2026.',
    })
    expect(m.score).toBe(30 + 25 + 8 + 4 + 10 + 6 + 5)
  })

  it('sorts reasons by weight desc', () => {
    const w = m.reasons.map((r) => r.weight)
    expect(w).toEqual([...w].sort((a, b) => b - a))
  })

  it('skips a company match on the startup itself', () => {
    const own = matchFounder(profile, startup({ name: 'Razorpay' }), strong, lexicon)
    expect(own.reasons.some((r) => r.kind === 'company')).toBe(false)
  })

  it('gives no hiring or role reason without an open role', () => {
    const none = matchFounder(profile, startup({ hiring: null, selection: 'yc-india-hiring' }), strong, lexicon)
    expect(none.reasons.map((r) => r.kind)).not.toContain('hiring')
    expect(none.reasons.map((r) => r.kind)).not.toContain('role')
  })
})

describe('cleanRole and withArticle', () => {
  it('cleans role titles', () => {
    expect(cleanRole('Staff Software Engineer (Bangalore, India)')).toBe('Staff Software Engineer')
    expect(cleanRole('Backend Engineer Full Time')).toBe('Backend Engineer')
    expect(cleanRole('Part-time: IB and Olympiad Math Teacher (Online)')).toBe('IB and Olympiad Math Teacher')
    expect(cleanRole('Part time:  Tutor  Full-time Contract')).toBe('Tutor')
    expect(cleanRole('Fullstack Engineer')).toBe('Fullstack Engineer')
  })
  it('strips a trailing dash suffix', () => {
    expect(cleanRole('Senior Frontend Developer - Analytics Platform')).toBe('Senior Frontend Developer')
    expect(cleanRole('Sales Engineer – Robotics & Automation')).toBe('Sales Engineer')
    expect(cleanRole('Full-stack Engineer')).toBe('Full-stack Engineer')
  })
  it('makes possessives', () => {
    expect(possessive('Acme')).toBe("Acme's")
    expect(possessive('Kalpa Labs')).toBe("Kalpa Labs'")
    expect(possessive('SuperKalam')).toBe("SuperKalam's")
  })
  it('uses the possessive in the skill fact', () => {
    const s = startup({ name: 'Kalpa Labs', oneLiner: 'Python tools' })
    const m = matchFounder(profile, s, founder('x', 'X'), lexicon)
    expect(m.reasons.find((r) => r.kind === 'skill')?.fact).toBe("Kalpa Labs' work involves Python, which is on your CV.")
  })
  it('picks a or an', () => {
    expect(withArticle('Applied AI Engineer')).toBe('an Applied AI Engineer')
    expect(withArticle('Founding Engineer')).toBe('a Founding Engineer')
  })
  it('uses clean roles and articles in reasons', () => {
    const s = startup({
      hiring: { ...startup().hiring!, role: 'Applied AI Engineer (Bangalore, India) Full Time' },
    })
    const m = matchFounder(profile, s, founder('x', 'X'), lexicon)
    expect(m.reasons.find((r) => r.kind === 'role')).toMatchObject({
      label: 'Applied AI Engineer',
      fact: 'Acme is hiring an Applied AI Engineer.',
    })
    expect(m.reasons.find((r) => r.kind === 'hiring')?.fact).toBe(
      'Acme had an open Applied AI Engineer role on YC as of 3 Nov 2026.',
    )
  })
})

describe('skill facts', () => {
  const p = { ...profile, skills: ['Python', 'React', 'Fintech', 'Computer Science', 'Payments'] }
  const skillOf = (s: Startup) => matchFounder(p, s, founder('x', 'X'), lexicon).reasons.find((r) => r.kind === 'skill')
  it('never uses sector or generic entries', () => {
    const s = startup({ oneLiner: 'Fintech for Computer Science students', tags: [] })
    expect(skillOf(s)).toBeUndefined()
  })
  it('does not double count a skill that is also a tag', () => {
    expect(skillOf(startup({ oneLiner: 'Python payments', tags: ['Python'] }))).toBeUndefined()
  })
  it('uses is or are', () => {
    expect(skillOf(startup({ oneLiner: 'Python and React apps', tags: [] }))?.fact).toBe(
      "Acme's work involves Python and React, which are on your CV.",
    )
  })
})

describe('startupCities', () => {
  it('maps aliases and Remote', () => {
    expect(startupCities(startup({ city: 'Gurugram, HR, IN', hiring: null }))).toEqual(['Delhi NCR'])
    expect(
      startupCities(startup({ city: 'Pune, MH, IN', hiring: { ...startup().hiring!, location: 'IN / Remote (IN)' } })),
    ).toEqual(['Pune', 'Remote'])
  })
})

describe('rankAll', () => {
  it('orders by score, then startup, then founder name', () => {
    const a = startup({ id: 'a', name: 'Alpha', founders: [founder('a2', 'Zed'), founder('a1', 'Amy')] })
    const b = startup({ id: 'b', name: 'Beta', founders: [strong] })
    const r = rankAll(profile, [a, b], lexicon)
    expect(r.map((x) => x.founder.name)).toEqual(['Asha', 'Amy', 'Zed'])
  })
})

describe('matchLevel', () => {
  it('uses the thresholds', () => {
    expect([0, 7, 8, 19, 20, 39, 40].map(matchLevel)).toEqual([
      'Low', 'Low', 'Some', 'Some', 'Good', 'Good', 'Strong',
    ])
  })
})

describe('real data smoke test', () => {
  it('ranks all 78 founders for the sample CV', () => {
    const text = readFileSync(new URL('../data/sample-cv.txt', import.meta.url), 'utf8')
    const r = rankAll({ ...emptyProfile, ...extractProfile(text, lexicon) }, startups as Startup[], lexicon)
    expect(r).toHaveLength(78)
    expect(r[0].score).toBeGreaterThan(0)
  })
})

describe('threadCounts', () => {
  const r = (kind: Reason['kind'], label: string): Reason => ({ kind, label, fact: '', weight: 1 })
  const m = (...reasons: Reason[]) => ({ reasons }) as Match
  it('counts founders per shared school, company, city and interest, busiest first', () => {
    const matches = [
      m(r('company', 'Swiggy'), r('city', 'Bengaluru'), r('skill', 'Python')),
      m(r('school', 'IIT Delhi'), r('city', 'Bengaluru')),
      m(r('city', 'Bengaluru'), r('role', 'Engineer')),
      m(),
    ]
    expect(threadCounts(matches)).toEqual([
      { label: 'Bengaluru', count: 3 },
      { label: 'Swiggy', count: 1 },
      { label: 'IIT Delhi', count: 1 },
    ])
  })
  it('caps the list', () => {
    const matches = ['A', 'B', 'C'].map((x) => m(r('interest', x)))
    expect(threadCounts(matches, 2)).toHaveLength(2)
  })
})
