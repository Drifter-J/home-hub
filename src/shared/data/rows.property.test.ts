import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { RUNS, group, hub, inOrder, moneyEntry, plan, settings, storiesOf, todo } from '../../../tests/units/madeUp'
import {
  changesBetween,
  groupFromRow,
  groupToRow,
  moneyFromRow,
  moneyToRow,
  planFromRow,
  planToRow,
  settingsFromRow,
  settingsToRow,
  todoFromRow,
  todoToRow,
  withChanges,
} from './rows'
import type { HubData } from './types'

/** Rules that hold for anything sent to the database, checked with made-up data. */

/** As the row arrives after travelling as text, which is how it goes to the database and waits in the queue. */
const sent = (row: object): unknown => JSON.parse(JSON.stringify(row))

/** A list as it was and as it became: some items the same, some edited, some removed and some added. */
const TAGS = ['same', 'edited', 'removed', 'added'] as const
function lists<T extends { id: string }>(item: fc.Arbitrary<T>) {
  return storiesOf(item, TAGS).map((stories) => ({
    before: stories.flatMap(({ first, tag }) => (tag === 'added' ? [] : [first])),
    after: stories.flatMap(({ first, second, tag }) => (tag === 'removed' ? [] : [tag === 'same' ? first : second])),
  }))
}
const twoHubs = fc
  .record({ todos: lists(todo), groups: lists(group), money: lists(moneyEntry), plans: lists(plan) })
  .chain(({ todos, groups, money, plans }) =>
    fc.tuple(settings, fc.option(settings)).map(([was, became]): [HubData, HubData] => [
      { todos: todos.before, groups: groups.before, money: money.before, plans: plans.before, settings: was },
      { todos: todos.after, groups: groups.after, money: money.after, plans: plans.after, settings: became ?? was },
    ]),
  )

describe('a database row', () => {
  it('gives back the same to-do, plan, group, money entry or settings it was made from', () =>
    fc.assert(
      fc.property(todo, plan, group, moneyEntry, settings, (aTodo, aPlan, aGroup, anEntry, someSettings) => {
        expect(todoFromRow(sent(todoToRow(aTodo)))).toStrictEqual(aTodo)
        expect(planFromRow(sent(planToRow(aPlan)))).toStrictEqual(aPlan)
        expect(groupFromRow(sent(groupToRow(aGroup)))).toStrictEqual(aGroup)
        expect(moneyFromRow(sent(moneyToRow(anEntry)))).toStrictEqual(anEntry)
        expect(settingsFromRow(sent(settingsToRow(someSettings)))).toStrictEqual(someSettings)
      }),
    ))
})

describe('working out what changed', () => {
  it('finds nothing to send between data and a copy of it', () =>
    fc.assert(
      fc.property(hub, (data) => {
        expect(changesBetween(data, structuredClone(data))).toEqual([])
      }),
    ))

  it('finds exactly the changes that turn the old data into the new', () =>
    fc.assert(
      fc.property(twoHubs, ([before, after]) => {
        const changes = changesBetween(before, after)
        expect(inOrder(withChanges(before, changes))).toStrictEqual(inOrder(after))
        /* And nothing more than that: one change at most for each item, and none for one left alone. */
        const untouched = new Set<unknown>([...before.todos, ...before.groups, ...before.money, ...before.plans])
        const kept = [...after.todos, ...after.groups, ...after.money, ...after.plans].filter((item) =>
          untouched.has(item),
        )
        expect(new Set(changes.map((change) => `${change.table} ${change.id}`)).size).toBe(changes.length)
        expect(changes.filter((change) => kept.some((item) => item.id === change.id))).toEqual([])
      }),
      { numRuns: RUNS ?? 500 },
    ))
})
