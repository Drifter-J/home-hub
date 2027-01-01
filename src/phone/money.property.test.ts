import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { otherPerson } from '@/shared/people'
import { pence, person } from '../../tests/units/madeUp'
import { sharesFor } from './money'

/** Rules that hold for any expense being typed in, checked with made-up ones. */

describe('the shares of an expense being typed in', () => {
  it('always add up to the cost, whoever paid, split in half or owed in full', () =>
    fc.assert(
      fc.property(pence, person, fc.constantFrom('equal' as const, 'full' as const), (cost, paidBy, split) => {
        const { meldee = NaN, jaye = NaN } = sharesFor(cost, paidBy, split, null) ?? {}
        expect(meldee + jaye).toBe(cost)
        expect([meldee, jaye].filter((share) => !Number.isInteger(share) || share < 0)).toEqual([])
      }),
    ))

  it('give a typed share to the person who didn’t pay and the rest to the one who did, or nothing if it is too much', () =>
    fc.assert(
      fc.property(pence, person, pence, (cost, paidBy, typed) => {
        const shares = typed > cost ? null : { [paidBy]: cost - typed, [otherPerson(paidBy)]: typed }
        expect(sharesFor(cost, paidBy, 'amounts', typed)).toEqual(shares)
      }),
    ))
})
