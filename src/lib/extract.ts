import type { Entry, Lexicon, UserProfile } from '../types'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Whole-word, case-insensitive alias match; spaces in an alias match any whitespace run.
// Same rule as the Python scripts.
function aliasRegex(alias: string): RegExp {
  const body = alias.trim().split(/\s+/).map(escape).join('\\s+')
  return new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`, 'i')
}

export function findEntries(text: string, entries: Entry[]): string[] {
  return entries
    .filter((e) => e.aliases.some((a) => aliasRegex(a).test(text)))
    .map((e) => e.name)
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const NAME_LINE = /^[A-Za-z.'’-]+(?:\s+[A-Za-z.'’-]+){1,3}$/

export function extractProfile(
  text: string,
  lexicon: Lexicon,
): Pick<UserProfile, 'name' | 'email' | 'education' | 'companies' | 'skills'> {
  const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? ''
  return {
    name: NAME_LINE.test(firstLine) ? firstLine : '',
    email: text.match(EMAIL)?.[0] ?? '',
    education: findEntries(text, lexicon.institutions),
    companies: findEntries(text, lexicon.companies),
    skills: findEntries(text, lexicon.skills),
  }
}
