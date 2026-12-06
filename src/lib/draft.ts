import type { UserProfile } from '../types'
import { joinAnd, possessive, withArticle } from './match'
import type { Match, Reason, ReasonKind } from './match'

export interface Draft {
  subject: string
  body: string
  facts: string[]
}

// Content rule: a draft states only match Reason facts, the user's own profile fields,
// and the startup name and founder first name. Nothing else.
export function draftEmail(p: UserProfile, m: Match): Draft {
  const find = (k: ReasonKind): Reason | undefined => m.reasons.find((r) => r.kind === k)
  const first = m.founder.name.trim().split(/\s+/)[0] ?? ''
  const startup = m.startup.name
  const name = p.name.trim()
  const school = find('school')
  const company = find('company')
  const role = find('role')
  const interest = find('interest')
  const skill = find('skill')
  const facts: string[] = []
  const take = (r: Reason) => {
    facts.push(r.fact)
    return r.label
  }

  const subject = school
    ? `Fellow ${school.label} alum, interested in ${startup}`
    : company
      ? `Ex-${company.label}, interested in ${startup}`
      : role
        ? `Interested in the ${role.label} role at ${startup}`
        : `Interested in ${startup}`

  // P1: the shared school or company comes first, since it is the strongest overlap.
  const lead = school
    ? `${name ? `I'm ${name}, and like` : 'Like'} you, I studied at ${take(school)}.`
    : company
      ? `${name ? `I'm ${name}, and like` : 'Like'} you, I worked at ${take(company)}.`
      : name
        ? `I'm ${name}.`
        : ''
  const headline = name ? p.headline.trim().replace(/[.\s]+$/, '') : ''
  const p1 = [lead, headline && `${headline}.`].filter(Boolean).join(' ')

  let p2 = interest
    ? `I've been following ${possessive(startup)} work in ${take(interest)}.`
    : `I've been following what you're building at ${startup}.`
  if (role)
    p2 += ` I saw you're hiring ${withArticle(take(role))}, which is the kind of role I'm looking for.`
  if (skill) p2 += ` Your work involves ${joinAnd(take(skill).split(', '))}, which I have worked with.`

  const pitch = p.pitch.trim()
  const p3 = pitch || (p.skills.length ? `I've worked with ${joinAnd(p.skills.slice(0, 3))}.` : '')

  const signOff = ['Thanks,', name, p.email.trim()].filter(Boolean)
  const body = [
    `Hi ${first},`,
    p1,
    p2,
    p3,
    'Would you be open to a quick 15-minute chat this week?',
    name ? signOff.join('\n') : 'Thanks',
  ]
    .filter(Boolean)
    .join('\n\n')

  return { subject, body, facts }
}
