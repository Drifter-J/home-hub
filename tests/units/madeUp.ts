import * as fc from 'fast-check'
import { CATEGORIES, CURRENCY_CODES } from '@/shared/data/money'
import type { Expense, Group, HubData, MoneyEntry, Payment, Plan, Settings, Todo } from '@/shared/data/types'
import { OWNERS, PEOPLE } from '@/shared/people'

/**
 * Made-up data for the `*.property.test.ts` files: fast-check draws as many cases as a test asks for, and
 * every one is valid as the app understands it. Nothing here is a real name, place or amount.
 */

/*
 * `SEED=<seed> npm test -- <file>` draws the same cases again, to replay a failure.
 * `RUNS=<number>` draws that many for each rule, instead of the usual hundred or so.
 */
const fromEnv = (name: string) => (process.env[name] ? Number(process.env[name]) : undefined)
/** How many cases to draw, when someone asked for a number of their own. */
export const RUNS = fromEnv('RUNS')
fc.configureGlobal({ seed: fromEnv('SEED'), numRuns: RUNS })

/** The largest amount that can be typed: seven figures before the point. */
export const MOST_PENCE = 999_999_999
/** The last moment a date can hold. Later than that, it can't be written as a database time. */
const LAST_MOMENT = 8_640_000_000_000_000

/** Objects as the app makes them. Without this, fast-check also tries ones with no prototype. */
export const PLAIN = { noNullPrototype: true } as const

export const person = fc.constantFrom(...PEOPLE)
export const currency = fc.constantFrom(...CURRENCY_CODES)
export const pence = fc.integer({ min: 1, max: MOST_PENCE })
export const id = fc.stringMatching(/^[0-9a-f]{24}$/)
/** Any letters at all, from any alphabet, emoji included. */
export const words = fc.string({ unit: 'grapheme', minLength: 1, maxLength: 24 })
const moment = fc.integer({ min: 0, max: LAST_MOMENT })
const two = (n: number) => String(n).padStart(2, '0')
export const day = fc
  .tuple(fc.integer({ min: 1970, max: 2199 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${two(m)}-${two(d)}`)

export const todo: fc.Arbitrary<Todo> = fc.record(
  {
    id,
    list: fc.constantFrom('meldee', 'jaye', 'shopping'),
    title: words,
    createdAt: moment,
    due: day,
    doneAt: moment,
  },
  { noNullPrototype: true, requiredKeys: ['id', 'list', 'title', 'createdAt'] },
)

/** A start and an end, in minutes after midnight, the end later. */
const minutes = fc
  .tuple(fc.integer({ min: 0, max: 1440 }), fc.integer({ min: 0, max: 1440 }))
  .filter(([a, b]) => a !== b)
  .map(([a, b]) => ({ start: Math.min(a, b), end: Math.max(a, b) }))
const planBase = fc.record(
  {
    id,
    owner: fc.constantFrom(...OWNERS),
    title: words,
    date: day,
    tentative: fc.constant(true as const),
    google: fc.constantFrom('open', 'repeat', 'locked'),
  },
  { noNullPrototype: true, requiredKeys: ['id', 'owner', 'title', 'date'] },
)
export const plan: fc.Arbitrary<Plan> = fc.oneof(
  planBase,
  fc.tuple(planBase, minutes).map(([base, times]) => ({ ...base, ...times })),
)

export const group: fc.Arbitrary<Group> = fc.record({ id, name: words, currency, createdAt: moment }, PLAIN)

const entryBase = { id, date: day, pence, createdAt: moment, currency, addedBy: person, group: id }
const entryKeys = ['id', 'date', 'pence', 'createdAt', 'currency'] as const
export const payment: fc.Arbitrary<Payment> = fc.record(
  { kind: fc.constant('payment' as const), from: person, ...entryBase },
  { noNullPrototype: true, requiredKeys: ['kind', 'from', ...entryKeys] },
)
export const expense: fc.Arbitrary<Expense> = fc
  .tuple(
    fc.record(
      {
        kind: fc.constant('expense' as const),
        title: words,
        paidBy: person,
        category: fc.constantFrom(...CATEGORIES),
        ...entryBase,
      },
      { noNullPrototype: true, requiredKeys: ['kind', 'title', 'paidBy', ...entryKeys] },
    ),
    /* How much of it is Meldee's, as a part of the whole. */
    fc.double({ min: 0, max: 1, noNaN: true }),
  )
  .map(([base, part]) => {
    const meldee = Math.round(base.pence * part)
    return { ...base, shares: { meldee, jaye: base.pence - meldee } }
  })
export const moneyEntry: fc.Arbitrary<MoneyEntry> = fc.oneof(expense, payment)

/* It may end before it starts, while someone is halfway through changing it. */
const period = fc.record({ from: fc.integer({ min: 0, max: 1440 }), to: fc.integer({ min: 0, max: 1440 }) }, PLAIN)
export const settings: fc.Arbitrary<Settings> = fc.record(
  { wallTimes: fc.array(period, { maxLength: 4 }), wakeMinutes: fc.integer({ min: 1, max: 1440 }) },
  PLAIN,
)

/** A list in which no two items share an id, as every saved list is. */
export const listOf = <T extends { id: string }>(item: fc.Arbitrary<T>, maxLength = 6) =>
  fc.uniqueArray(item, { maxLength, selector: (one) => one.id })

export const hub: fc.Arbitrary<HubData> = fc.record(
  { todos: listOf(todo), groups: listOf(group), money: listOf(moneyEntry), plans: listOf(plan), settings },
  PLAIN,
)

/** The same data whatever order its lists are in, to compare two of them. */
export const inOrder = (data: HubData): HubData => {
  const sorted = <T extends { id: string }>(items: T[]) => items.toSorted((a, b) => (a.id < b.id ? -1 : 1))
  return {
    todos: sorted(data.todos),
    groups: sorted(data.groups),
    money: sorted(data.money),
    plans: sorted(data.plans),
    settings: data.settings,
  }
}

/**
 * One item at two moments, with what happened to it in between: `first` and `second` have the same id and
 * are different objects. A list of these never has two with the same id.
 */
export const storiesOf = <T extends { id: string }, Tag extends string>(item: fc.Arbitrary<T>, tags: readonly Tag[]) =>
  fc.uniqueArray(
    fc
      .record({ first: item, other: item, tag: fc.constantFrom(...tags) })
      .map(({ first, other, tag }) => ({ first, second: { ...other, id: first.id }, tag })),
    { maxLength: 6, selector: (story) => story.first.id },
  )
