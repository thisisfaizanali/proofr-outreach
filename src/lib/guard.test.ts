import { describe, expect, it } from 'vitest'
import type { Lexicon } from '../types'
import { checkPolish } from './guard'
import type { GuardContext } from './guard'

const lexicon: Lexicon = {
  institutions: [
    { name: 'IIT Delhi', aliases: ['IIT Delhi'] },
    { name: 'Stanford', aliases: ['Stanford'] },
  ],
  companies: [
    { name: 'Google', aliases: ['Google'] },
    { name: 'Razorpay', aliases: ['Razorpay'] },
  ],
  skills: [],
}

const original = `Hi Kumar,

I'm Asha Rao, and like you, I studied at IIT Delhi. I built a payments tool.

I've been following Acme's work in fintech. I run 3 campus stores that taught me about payments.

Would you be open to a quick 15-minute chat this week?

Thanks,
Asha Rao
asha@example.com`

const ctx: GuardContext = {
  founderFirst: 'Kumar',
  startupNames: ['Acme', 'Merlin AI', 'Beta Labs'],
  currentStartup: 'Acme',
  lexicon,
  allowedText: `${original}\nStudied at IIT Delhi\nI run 3 campus stores\nAsha Rao asha@example.com`,
}

const clean = `Hi Kumar,

I'm Asha Rao. Like you, I studied at IIT Delhi, and I have built a payments tool. I follow Acme's work in fintech, and my 3 campus stores gave me a real feel for payments.

Would you be open to a quick 15-minute chat this week?

Thanks,
Asha Rao
asha@example.com`

const check = (text: string) => checkPolish(text, original, ctx)

describe('checkPolish', () => {
  it('passes a clean rewrite, including numbers from the pitch and the original', () => {
    expect(check(clean)).toEqual({ ok: true, problems: [] })
  })

  it('flags a company or school that is not in the facts', () => {
    const r = check(clean.replace('a payments tool', 'a payments tool at Google'))
    expect(r.ok).toBe(false)
    expect(r.problems).toEqual(['Mentions Google, which is not in your facts.'])
    expect(check(clean.replace('IIT Delhi', 'Stanford')).problems).toContain(
      'Mentions Stanford, which is not in your facts.',
    )
  })

  it('flags a different startup but not the current one', () => {
    const r = check(clean.replace('Acme', 'Merlin AI'))
    expect(r.problems).toEqual(['Mentions Merlin AI, a different startup.'])
  })

  it('flags a new number', () => {
    expect(check(clean.replace('3 campus', '5 campus')).problems).toEqual(['Adds the number 5.'])
    expect(check(`${clean}\nI grew sales 40%.`).problems).toEqual(['Adds the number 40%.'])
  })

  it('flags a dropped greeting', () => {
    expect(check(clean.replace('Hi Kumar,', 'Hello there,')).problems).toEqual(['Drops the greeting to Kumar.'])
  })

  it('flags text that is too long', () => {
    const r = check(`${clean} ${'word '.repeat(150)}`)
    expect(r.problems.some((p) => p.startsWith('Too long ('))).toBe(true)
  })

  it('flags empty or tiny output', () => {
    expect(check('').problems).toContain('The AI returned too little text.')
    expect(check('Hi Kumar, thanks.').problems).toContain('The AI returned too little text.')
  })
})
