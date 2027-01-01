import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { otherPerson } from '@/shared/people'
import { currency, moneyEntry, pence, person } from '../../../tests/units/madeUp'
import { balanceFor, formatPence, owedInFull, parseAmount, plainAmount, splitEqually } from './money'
import type { MoneyEntry } from './types'

/** Rules that hold for any amount, checked with made-up ones. */

/* Small enough that thirty of them can still be typed as one amount, which is how a balance is settled. */
const entries = fc.array(
  moneyEntry.map((entry): MoneyEntry => {
    if (entry.kind === 'payment') return { ...entry, pence: Math.ceil(entry.pence / 100) }
    const meldee = Math.ceil(entry.shares.meldee / 100)
    const jaye = Math.ceil(entry.shares.jaye / 100)
    return { ...entry, pence: meldee + jaye, shares: { meldee, jaye } }
  }),
  { maxLength: 30 },
)

describe('splitting a cost', () => {
  it('in half gives shares that add up, with any odd penny to whoever paid', () =>
    fc.assert(
      fc.property(pence, person, (cost, paidBy) => {
        const shares = splitEqually(cost, paidBy)
        expect(shares.meldee + shares.jaye).toBe(cost)
        expect(shares[paidBy] - shares[otherPerson(paidBy)]).toBe(cost % 2)
      }),
    ))

  it('so that one person owes it all leaves nothing to the one who paid', () =>
    fc.assert(
      fc.property(pence, person, (cost, paidBy) => {
        expect(owedInFull(cost, paidBy)).toEqual({ [paidBy]: 0, [otherPerson(paidBy)]: cost })
      }),
    ))
})

describe('the balance', () => {
  it('of one person is the exact opposite of the other’s', () =>
    fc.assert(
      fc.property(entries, (list) => {
        expect(balanceFor(list, 'meldee') + balanceFor(list, 'jaye')).toBe(0)
      }),
    ))

  it('is exactly nothing once the whole of it is paid, as Settle up offers', () =>
    fc.assert(
      fc.property(entries, person, currency, (list, me, code) => {
        const balance = balanceFor(list, me)
        fc.pre(balance !== 0)
        /* As the screen does: the amount is written into the field, then read back from it. */
        const typed = parseAmount(plainAmount(Math.abs(balance), code), code)
        expect(typed).toBe(Math.abs(balance))
        const paid: MoneyEntry = {
          kind: 'payment',
          id: 'settled',
          date: '2027-01-14',
          from: balance > 0 ? otherPerson(me) : me,
          pence: typed ?? 0,
          currency: code,
          createdAt: 1,
        }
        expect(balanceFor([...list, paid], me)).toBe(0)
        expect(balanceFor([...list, paid], otherPerson(me))).toBe(0)
      }),
    ))
})

describe('an amount', () => {
  it('is read back as the same amount, however it was written', () =>
    fc.assert(
      fc.property(pence, currency, (amount, code) => {
        expect(parseAmount(plainAmount(amount, code), code)).toBe(amount)
        expect(parseAmount(formatPence(amount, code), code)).toBe(amount)
      }),
    ))
})
