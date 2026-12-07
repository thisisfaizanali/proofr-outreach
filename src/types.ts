export interface Founder {
  id: string
  name: string
  title: string | null
  bio: string | null
  linkedin: string | null
  education: string[]
  pastCompanies: string[]
  source: string
}

export interface Startup {
  id: string
  name: string
  website: string | null
  domain: string | null
  logo: string | null
  oneLiner: string | null
  description: string | null
  industry: string | null
  tags: string[]
  city: string | null
  batch: string | null
  teamSize: number | null
  hiring: {
    role: string
    location: string
    experience: string
    postingAge: string
    listedRoles: number | null
  } | null
  selection: 'hiring-list' | 'yc-india-hiring'
  jobsUrl: string
  ycUrl: string
  founders: Founder[]
}

export type MxProvider = 'google' | 'microsoft' | 'zoho' | 'other'

export type EmailStatus =
  | 'verified'
  | 'published'
  | 'pattern-learned'
  | 'catch-all'
  | 'guess'
  | 'no-mx'
  | 'no-domain'

export interface EmailGuess {
  founderId: string
  domain: string
  mx: boolean
  mxProvider: MxProvider | null
  candidates: { email: string; pattern: string; smtp: 'accepted' | 'rejected' | 'unknown' | null }[]
  best: string | null
  status: EmailStatus
  evidence: string
  sources: string[]
}

export interface DomainInfo {
  startupId: string
  domain: string
  emails: { email: string; kind: 'role' | 'personal'; source: string }[]
  otherPersonalCount: number
  learnedPattern: string | null
  catchAll: boolean | null
  smtp: 'ok' | 'blocked' | 'not-run'
}

export interface Entry {
  name: string
  aliases: string[]
}

export interface Lexicon {
  institutions: Entry[]
  companies: Entry[]
  skills: Entry[]
}

export interface UserProfile {
  name: string
  email: string
  headline: string
  education: string[]
  companies: string[]
  skills: string[]
  interests: string[]
  roles: string[]
  cities: string[]
  pitch: string
  cvText: string
}
