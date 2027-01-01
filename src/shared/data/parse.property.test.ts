import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, CURRENCY_CODES } from './money'
import { RUNS, expense, group, hub, payment, plan, settings, todo } from '../../../tests/units/madeUp'
import { parseHub } from './parse'
import type { HubData } from './types'

/** Rules that hold for anything found saved on the device, checked with made-up data and made-up junk. */

const small = fc.integer({ min: -1, max: 1441 })
/** Things that are nearly right: a number just out of range, shares that don't add up, a time that runs backwards. */
const nearly = fc.oneof(
  small,
  fc.record({ meldee: small, jaye: small }),
  fc.array(fc.record({ from: small, to: small }), { maxLength: 2 }),
  fc.constantFrom('', 'meldee', 'both', 'shopping', '2027-02-31x', '2027-13-01', 1.5, 'XYZ'),
)
/** Those, and anything else that can be saved as text. */
const junk = fc.oneof({ weight: 3, arbitrary: nearly }, { weight: 1, arbitrary: fc.jsonValue() })
/** A good item with some of its parts taken away or swapped, for junk or for another of its parts, and some junk added. */
const damaged = (item: fc.Arbitrary<object>) =>
  fc
    .tuple(item, fc.dictionary(fc.string({ maxLength: 3 }), junk, { maxKeys: 2 }), fc.array(fc.nat(), { maxLength: 3 }))
    .chain(([good, extra, picks]) => {
      const keys = Object.keys(good)
      const hit = picks.map((pick) => keys[pick % keys.length] ?? '')
      const swapped = fc.oneof(fc.option(junk, { nil: undefined }), fc.constantFrom<unknown>(...Object.values(good)))
      return fc.tuple(...hit.map(() => swapped)).map((values) => ({
        ...good,
        ...extra,
        ...Object.fromEntries(hit.map((key, i) => [key, values[i]])),
      }))
    })
const anyOf = (item: fc.Arbitrary<object>) => fc.oneof(item, damaged(item), junk)
const damagedHub = fc.record(
  {
    todos: fc.oneof(fc.array(anyOf(todo)), junk),
    groups: fc.oneof(fc.array(anyOf(group)), junk),
    money: fc.oneof(fc.array(anyOf(fc.oneof(expense, payment))), junk),
    plans: fc.oneof(fc.array(anyOf(plan)), junk),
    settings: anyOf(settings),
  },
  { requiredKeys: [] },
)

const isText = (value: unknown) => typeof value === 'string' && value.length > 0
const isCount = (value: unknown) => Number.isInteger(value) && Number(value) >= 0
const isMinute = (value: unknown) => isCount(value) && Number(value) <= 1440
const isDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const oneOf = (allowed: readonly unknown[]) => (value: unknown) => allowed.includes(value)
const isPerson = oneOf(['meldee', 'jaye'])
const isCurrency = oneOf(CURRENCY_CODES)
/** A part that may be left out, but not present and wrong. */
const ifThere = (check: (value: unknown) => boolean) => (value: unknown) => value === undefined || check(value)

type Checks = Record<string, (value: unknown) => boolean>
const TODO: Checks = {
  id: isText,
  title: isText,
  createdAt: isCount,
  list: oneOf(['meldee', 'jaye', 'shopping']),
  due: ifThere(isDay),
  doneAt: ifThere(isCount),
}
const GROUP: Checks = { id: isText, name: isText, createdAt: isCount, currency: isCurrency }
const ENTRY: Checks = {
  id: isText,
  date: isDay,
  createdAt: isCount,
  pence: (value) => isCount(value) && value !== 0,
  currency: isCurrency,
  group: ifThere(isText),
  addedBy: ifThere(isPerson),
}
const PAYMENT: Checks = { ...ENTRY, kind: oneOf(['payment']), from: isPerson }
const EXPENSE: Checks = {
  ...ENTRY,
  kind: oneOf(['expense']),
  title: isText,
  paidBy: isPerson,
  category: ifThere(oneOf(CATEGORIES)),
  shares: () => true,
}
const PLAN: Checks = {
  id: isText,
  title: isText,
  date: isDay,
  owner: oneOf(['meldee', 'jaye', 'both']),
  start: ifThere(isMinute),
  end: ifThere(isMinute),
  tentative: ifThere(oneOf([true])),
  google: ifThere(oneOf(['open', 'repeat', 'locked'])),
}

/** The parts of an item that are wrong, missing, or shouldn't be there at all. */
const wrongIn = (item: object, checks: Checks) => {
  const parts: Record<string, unknown> = { ...item }
  return [
    ...Object.keys(checks).filter((key) => !checks[key]?.(parts[key])),
    ...Object.keys(parts).filter((key) => !(key in checks) || parts[key] === undefined),
  ]
}

/**
 * Everything the rest of the app takes for granted about saved data, written out without the code that checks
 * it. Gives each thing that is wrong, so nothing at all means the data is well-formed.
 */
function problemsWith(data: HubData): string[] {
  const { wallTimes } = data.settings
  const found = [
    ...data.todos.map((item) => wrongIn(item, TODO)),
    ...data.groups.map((item) => wrongIn(item, GROUP)),
    ...data.money.map((item) => wrongIn(item, item.kind === 'payment' ? PAYMENT : EXPENSE)),
    ...data.plans.map((item) => wrongIn(item, PLAN)),
    wrongIn(data, {
      todos: Array.isArray,
      groups: Array.isArray,
      money: Array.isArray,
      plans: Array.isArray,
      settings: () => true,
    }),
    wrongIn(data.settings, { wallTimes: Array.isArray, wakeMinutes: (value) => isCount(value) && value !== 0 }),
    ...wallTimes.map((period) => wrongIn(period, { from: isMinute, to: isMinute })),
  ].flat()
  const unequal = data.money.filter((item) => {
    if (item.kind === 'payment') return false
    const { meldee, jaye } = item.shares
    return !isCount(meldee) || !isCount(jaye) || meldee + jaye !== item.pence || Object.keys(item.shares).length !== 2
  })
  const backwards = [
    ...data.plans.filter((item) => (item.start === undefined) !== (item.end === undefined)),
    ...data.plans.filter((item) => item.start !== undefined && item.end !== undefined && item.end <= item.start),
    ...wallTimes.filter((period) => period.to <= period.from),
  ]
  return [...found, ...unequal.map(() => 'shares'), ...backwards.map(() => 'times')]
}

describe('what is saved on the device', () => {
  it('loads as well-formed data whatever text is there', () =>
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: 'binary' }), fc.json()), (text) => {
        expect(problemsWith(parseHub(text))).toEqual([])
      }),
    ))

  it('loads as well-formed data however it was damaged, and saves again as the same', () =>
    fc.assert(
      fc.property(damagedHub, (saved) => {
        const loaded = parseHub(JSON.stringify(saved))
        expect(problemsWith(loaded)).toEqual([])
        expect(parseHub(JSON.stringify(loaded))).toStrictEqual(loaded)
      }),
      { numRuns: RUNS ?? 1000 },
    ))

  it('loads unchanged when nothing is wrong with it', () =>
    fc.assert(
      fc.property(hub, (data) => {
        expect(problemsWith(data)).toEqual([])
        expect(parseHub(JSON.stringify(data))).toStrictEqual(data)
      }),
    ))
})
