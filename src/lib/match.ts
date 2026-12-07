import type { Founder, Lexicon, Startup, UserProfile } from '../types'
import { findEntries } from './extract'

export const CITIES: { name: string; aliases: string[] }[] = [
  { name: 'Bengaluru', aliases: ['Bengaluru', 'Bangalore'] },
  { name: 'Delhi NCR', aliases: ['Delhi', 'New Delhi', 'Gurugram', 'Gurgaon', 'Noida'] },
  { name: 'Mumbai', aliases: ['Mumbai', 'Navi Mumbai', 'Thane'] },
  { name: 'Pune', aliases: ['Pune'] },
  { name: 'Hyderabad', aliases: ['Hyderabad'] },
  { name: 'Chennai', aliases: ['Chennai'] },
  { name: 'Remote', aliases: ['Remote'] },
]

const WEIGHTS = {
  school: 30,
  company: 25,
  interest: 8,
  maxInterests: 3,
  skill: 4,
  maxSkills: 4,
  role: 10,
  city: 6,
  hiring: 5,
}

const ROLE_KEYWORDS: Record<string, RegExp> = {
  Engineering: /engineer|developer|sde|backend|frontend|full.?stack|infrastructure/i,
  Product: /product manager|\bpm\b|product/i,
  Design: /design/i,
  'Data / ML': /\bml\b|machine learning|data|\bai\b/i,
  'Growth / Marketing': /growth|marketing|brand/i,
  'Sales / BD': /sales|business development|account|sdr|gtm|revenue/i,
  Operations: /operations|\bops\b|process/i,
  "Founder's Office": /founder'?s office|chief of staff/i,
}

// Sector and generic entries are not skills, so they never appear as skill facts.
const NOT_SKILL_FACTS = new Set([
  'Fintech', 'Healthtech', 'Edtech', 'Climate Tech', 'Agritech', 'E-commerce', 'SaaS', 'B2B',
  'Marketplace', 'Logistics', 'Insurtech', 'Gaming', 'Biotech', 'Computer Science', 'Statistics',
  'Operations', 'Finance', 'Consulting',
])

export function cleanRole(role: string): string {
  return role
    .replace(/\([^)]*\)/g, '')
    .replace(/^\s*part[- ]time:\s*/i, '')
    .replace(/\s+[-–]\s+.*$/, '')
    .replace(/(\s+(full[- ]time|contract))+\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export const possessive = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`)

export function withArticle(noun: string): string {
  return `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`
}

export type ReasonKind = 'school' | 'company' | 'interest' | 'skill' | 'role' | 'city' | 'hiring'

// `fact` is one true sentence about the overlap; the email step may quote it verbatim.
export interface Reason {
  kind: ReasonKind
  label: string
  fact: string
  weight: number
}

export interface Match {
  startup: Startup
  founder: Founder
  score: number
  reasons: Reason[]
}

export function startupCities(s: Startup): string[] {
  const text = `${s.city ?? ''} ${s.hiring?.location ?? ''}`.toLowerCase()
  return CITIES.filter((c) => c.aliases.some((a) => text.includes(a.toLowerCase()))).map((c) => c.name)
}

export const joinAnd = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`

export function matchFounder(p: UserProfile, s: Startup, f: Founder, lexicon: Lexicon): Match {
  const reasons: Reason[] = []
  const add = (kind: ReasonKind, label: string, fact: string, weight: number) =>
    reasons.push({ kind, label, fact, weight })

  for (const n of p.education.filter((e) => f.education.includes(e)))
    add('school', n, `You both studied at ${n}.`, WEIGHTS.school)

  for (const n of p.companies.filter((c) => f.pastCompanies.includes(c) && c !== s.name))
    add('company', n, `You both worked at ${n}.`, WEIGHTS.company)

  for (const t of p.interests.filter((i) => s.tags.includes(i)).slice(0, WEIGHTS.maxInterests))
    add('interest', t, `You're interested in ${t}, and ${s.name} works in ${t}.`, WEIGHTS.interest)

  const text = [s.hiring?.role, s.oneLiner, s.description, ...s.tags].filter(Boolean).join(' ')
  const tags = s.tags.map((t) => t.toLowerCase())
  const skills = findEntries(text, lexicon.skills)
    .filter((k) => p.skills.includes(k) && !NOT_SKILL_FACTS.has(k) && !tags.includes(k.toLowerCase()))
    .slice(0, WEIGHTS.maxSkills)
  if (skills.length)
    add(
      'skill',
      skills.join(', '),
      `${possessive(s.name)} work involves ${joinAnd(skills)}, which ${skills.length > 1 ? 'are' : 'is'} on your CV.`,
      WEIGHTS.skill * skills.length,
    )

  if (s.hiring) {
    if (p.roles.some((r) => ROLE_KEYWORDS[r]?.test(s.hiring!.role))) {
      const role = cleanRole(s.hiring.role)
      add('role', role, `${s.name} is hiring ${withArticle(role)}.`, WEIGHTS.role)
    }
  }

  const city = startupCities(s).find((c) => p.cities.includes(c))
  if (city) add('city', city, `${s.name} hires in ${city}, where you want to work.`, WEIGHTS.city)

  if (s.selection === 'hiring-list' && s.hiring)
    add(
      'hiring',
      'Hiring',
      `${s.name} had an open ${cleanRole(s.hiring.role)} role on YC as of 3 Nov 2026.`,
      WEIGHTS.hiring,
    )

  reasons.sort((a, b) => b.weight - a.weight)
  return { startup: s, founder: f, score: reasons.reduce((n, r) => n + r.weight, 0), reasons }
}

export function rankAll(p: UserProfile, startups: Startup[], lexicon: Lexicon): Match[] {
  return startups
    .flatMap((s) => s.founders.map((f) => matchFounder(p, s, f, lexicon)))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.startup.name.localeCompare(b.startup.name) ||
        a.founder.name.localeCompare(b.founder.name),
    )
}

export function matchLevel(score: number): 'Strong' | 'Good' | 'Some' | 'Low' {
  return score >= 40 ? 'Strong' : score >= 20 ? 'Good' : score >= 8 ? 'Some' : 'Low'
}

const THREAD_KINDS: ReasonKind[] = ['school', 'company', 'city', 'interest']

// How many founders each of your schools, companies, cities and interests reaches, busiest first.
export function threadCounts(matches: Match[], max = 8): { label: string; count: number }[] {
  const count = new Map<string, number>()
  for (const m of matches)
    for (const label of new Set(m.reasons.filter((r) => THREAD_KINDS.includes(r.kind)).map((r) => r.label)))
      count.set(label, (count.get(label) ?? 0) + 1)
  return [...count]
    .map(([label, n]) => ({ label, count: n }))
    .sort((a, b) => b.count - a.count)
    .slice(0, max)
}
