import { describe, expect, it } from 'vitest'
import type { MoneyEntry } from '@/shared/data/types'
import { entryWords, sharesFor } from './money'

describe('the shares of an expense being typed in', () => {
  it('always add up to the cost, however it is split', () => {
    for (const pence of [1, 3841, 6200])
      for (const split of ['equal', 'full', 'amounts'] as const) {
        const shares = sharesFor(pence, 'jaye', split, 1)
        expect((shares?.meldee ?? 0) + (shares?.jaye ?? 0)).toBe(pence)
      }
  })
  it('gives the typed share to the person who didn’t pay', () =>
    expect(sharesFor(6200, 'meldee', 'amounts', 4200)).toEqual({ meldee: 2000, jaye: 4200 }))
})

describe('a row of the list', () => {
  const expense: MoneyEntry = {
    kind: 'expense',
    id: 'a',
    createdAt: 1,
    date: '2026-12-28',
    title: 'Groceries',
    pence: 6420,
    paidBy: 'jaye',
    shares: { meldee: 3210, jaye: 3210 },
  }
  it('names who paid and the day, as the same person whoever is looking', () => {
    expect(entryWords(expense, 'jaye')).toEqual({
      payer: 'jaye',
      title: 'Groceries',
      detail: 'Jaye paid · Mon 28',
      amount: '£64.20',
      share: 'Meldee owes £32.10',
    })
    expect(entryWords(expense, 'meldee').share).toBe('You owe £32.10')
  })
  it('says so when the payer covered it all themselves', () =>
    expect(entryWords({ ...expense, shares: { meldee: 0, jaye: 6420 } }, 'meldee').share).toBe('Nothing owed'))
})
