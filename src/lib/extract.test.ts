import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import lexicon from '../data/lexicon.json'
import type { Lexicon } from '../types'
import { extractProfile, findEntries } from './extract'

const entries = [
  { name: 'IIT Bombay', aliases: ['IIT Bombay', 'IIT B'] },
  { name: 'Go', aliases: ['Go'] },
]

describe('findEntries', () => {
  it('matches whole words only', () => {
    expect(findEntries('Studied at IIT Bombay', entries)).toEqual(['IIT Bombay'])
    expect(findEntries('IIT B grad', entries)).toEqual(['IIT Bombay'])
    expect(findEntries('IIT Bx', entries)).toEqual([])
    expect(findEntries('Going, goal, ago', entries)).toEqual([])
  })
  it('is case-insensitive and tolerates extra whitespace', () => {
    expect(findEntries('iit   bombay', entries)).toEqual(['IIT Bombay'])
    expect(findEntries('IIT\nBombay', entries)).toEqual(['IIT Bombay'])
  })
  it('does not duplicate and keeps lexicon order', () => {
    expect(findEntries('go IIT Bombay IIT B', entries)).toEqual(['IIT Bombay', 'Go'])
  })
})

describe('extractProfile on the sample CV', () => {
  const text = readFileSync(new URL('../data/sample-cv.txt', import.meta.url), 'utf8')
  const p = extractProfile(text, lexicon as Lexicon)
  it('finds name and email', () => {
    expect(p.name).toBe('Aarav Mehta')
    expect(p.email).toBe('aarav.mehta.demo@example.com')
  })
  it('finds education, companies and skills', () => {
    expect(p.education).toContain('IIT Delhi')
    expect(p.companies).toEqual(expect.arrayContaining(['Razorpay', 'Swiggy']))
    expect(p.skills).toEqual(expect.arrayContaining(['Python', 'React']))
  })
})

describe('companies come only from the Experience section', () => {
  const companies = (text: string) => extractProfile(text, lexicon as Lexicon).companies
  it('gives a fresher with no Experience section no employer', () => {
    const cv = 'Faizan Ali\n\nAchievements:\nGoogle Summer of Code contributor\n\nSkills\nGoogle Cloud, Python'
    expect(companies(cv)).toEqual([])
  })
  it('ignores companies mentioned outside Experience', () => {
    const cv = 'Experience\nIntern, Swiggy\n\nProjects\nA search clone of Google'
    expect(companies(cv)).toEqual(['Swiggy'])
  })
  it('does not read a product name as the employer', () => {
    expect(companies('Work Experience\nBuilt on Google Cloud for a client')).toEqual([])
  })
  it('keeps a real employer inside Experience', () => {
    expect(companies('EXPERIENCE\nSoftware Engineer Intern, Google')).toEqual(['Google'])
  })
})
