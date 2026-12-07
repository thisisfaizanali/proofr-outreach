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

// Product words that make a company alias not an employer: "Google Cloud", "Google Summer of Code".
const PRODUCT = [
  'Cloud', 'Analytics', 'Summer of Code', 'Developers?', 'Student', 'Maps', 'Sheets', 'Colab', 'Ads',
  'Play', 'Firebase', 'Workspace', 'Certified', 'Certification', 'Scholar', 'Kickstart', 'Code Jam',
  'Hash Code', 'Crowdsource', 'AI', 'Assistant', 'APIs?', 'Console',
].map((w) => w.replace(/ /g, '\\s+')).join('|')

function companyRegex(alias: string): RegExp {
  const body = alias.trim().split(/\s+/).map(escape).join('\\s+')
  return new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])(?!\\s+(?:${PRODUCT})(?![A-Za-z0-9]))`, 'i')
}

const EXPERIENCE =
  /^(experience|work experience|professional experience|employment|employment history|internships|internship experience|work history)$/i
const SECTION =
  /^(education|projects|academic projects|personal projects|skills|technical skills|certifications|certificates|achievements|awards|activities|extracurricular|positions of responsibility|leadership|publications|interests|hobbies|languages|summary|objective|profile|coursework|volunteering)$/i

// Lines under every Experience-type heading, up to the next known section heading.
export function experienceText(text: string): string {
  const out: string[] = []
  let inside = false
  for (const line of text.split(/\r?\n/)) {
    const head = line.trim().replace(/:$/, '').trim()
    if (EXPERIENCE.test(head)) inside = true
    else if (SECTION.test(head)) inside = false
    else if (inside) out.push(line)
  }
  return out.join('\n')
}

// Employers only from the Experience section: a fresher without one gets [].
function findCompanies(text: string, entries: Entry[]): string[] {
  const exp = experienceText(text)
  return entries.filter((e) => e.aliases.some((a) => companyRegex(a).test(exp))).map((e) => e.name)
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
    companies: findCompanies(text, lexicon.companies),
    skills: findEntries(text, lexicon.skills),
  }
}
