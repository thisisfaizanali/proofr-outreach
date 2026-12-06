import type { Lexicon } from '../types'
import { findEntries } from './extract'

export interface GuardResult {
  ok: boolean
  problems: string[]
}

export interface GuardContext {
  founderFirst: string
  startupNames: string[]
  currentStartup: string
  lexicon: Lexicon
  // The original body, its facts and the user's own profile text: the only source of claims.
  allowedText: string
}

const MAX_WORDS = 160
const MIN_WORDS = 20

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordRe = (s: string) => new RegExp(`(?<![A-Za-z0-9])${escape(s.trim())}(?![A-Za-z0-9])`, 'i')
const numbers = (s: string) => (s.match(/\d[\d,.%]*/g) ?? []).map((n) => n.replace(/[,.]+$/, ''))

// The AI may only reword. Anything it adds that looks like a claim is reported here.
export function checkPolish(polished: string, _original: string, ctx: GuardContext): GuardResult {
  const problems: string[] = []
  const entries = [...ctx.lexicon.institutions, ...ctx.lexicon.companies]
  const allowed = new Set(findEntries(ctx.allowedText, entries))
  for (const name of findEntries(polished, entries)) {
    if (!allowed.has(name)) problems.push(`Mentions ${name}, which is not in your facts.`)
  }

  const current = ctx.currentStartup.trim()
  const rest = current ? polished.replace(new RegExp(escape(current), 'gi'), ' ') : polished
  const others = new Set(
    ctx.startupNames
      .map((n) => n.trim())
      .filter((n) => n && n.toLowerCase() !== current.toLowerCase()),
  )
  for (const name of others) {
    if (wordRe(name).test(rest)) problems.push(`Mentions ${name}, a different startup.`)
  }

  const known = new Set(numbers(ctx.allowedText))
  for (const n of new Set(numbers(polished))) {
    if (!known.has(n)) problems.push(`Adds the number ${n}.`)
  }

  if (!polished.toLowerCase().includes(ctx.founderFirst.toLowerCase())) {
    problems.push(`Drops the greeting to ${ctx.founderFirst}.`)
  }

  const count = polished.split(/\s+/).filter(Boolean).length
  if (count > MAX_WORDS) problems.push(`Too long (${count} words).`)
  if (count < MIN_WORDS) problems.push('The AI returned too little text.')

  return { ok: problems.length === 0, problems }
}
