import { describe, expect, it } from 'vitest'
import type { Expense, MoneyEntry } from '@/shared/data/types'
import type { Person } from '@/shared/people'
import { entryWords, sharesFor, splitOf, whoOwes } from './money'
import { owingText } from './styles'

describe('the shares of an expense being typed in', () => {
  it('gives the typed share to the person who didn’t pay', () =>
    expect(sharesFor(6200, 'mel', 'amounts', 4200)).toEqual({ mel: 2000, jay: 4200 }))
})

describe('the split of a saved expense', () => {
  it('is the choice that gives the same shares again', () => {
    const base = {
      kind: 'expense',
      currency: 'GBP',
      id: 'a',
      createdAt: 1,
      date: '2026-12-28',
      title: 'Groceries',
    } as const
    for (const pence of [1, 3841, 6200])
      for (const paidBy of ['mel', 'jay'] as const)
        for (const split of ['equal', 'full', 'amounts'] as const) {
          const shares = sharesFor(pence, paidBy, split, 0)
          if (!shares) throw new Error('No shares')
          const saved: Expense = { ...base, pence, paidBy, shares }
          expect(sharesFor(pence, paidBy, splitOf(saved), 0)).toEqual(shares)
        }
  })
})

describe('a row of the list', () => {
  const expense: MoneyEntry = {
    kind: 'expense',
    currency: 'GBP',
    id: 'a',
    createdAt: 1,
    date: '2026-12-28',
    title: 'Groceries',
    pence: 6420,
    paidBy: 'jay',
    shares: { mel: 3210, jay: 3210 },
  }
  it('names who paid and the day, as the same person whoever is looking', () => {
    expect(entryWords(expense, 'jay')).toEqual({
      payer: 'jay',
      title: 'Groceries',
      detail: 'Jay paid · Mon 28',
      amount: '£64.20',
      share: 'Mel owes £32.10',
      owing: 'mel',
    })
    expect(entryWords(expense, 'mel')).toMatchObject({ share: 'You owe £32.10', owing: 'mel' })
  })
  it('says so when the payer covered it all themselves', () =>
    expect(entryWords({ ...expense, shares: { mel: 0, jay: 6420 } }, 'mel')).toMatchObject({
      share: 'Nothing owed',
      owing: null,
    }))
})

describe('the colour of an amount owed', () => {
  const colour = (pence: number, me: Person) => owingText(whoOwes(pence, me))
  it('is the colour of whoever owes it, on both phones', () => {
    expect([colour(-1, 'mel'), colour(1, 'jay')]).toEqual(['text-person-1', 'text-person-1'])
    expect([colour(1, 'mel'), colour(-1, 'jay')]).toEqual(['text-person-2', 'text-person-2'])
  })
  it('is no one’s when it is level', () => expect(colour(0, 'mel')).toBeUndefined())
})
