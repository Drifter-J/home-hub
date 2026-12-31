import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { group, inOrder, moneyEntry, plan, settings, storiesOf, todo } from '../../../tests/units/madeUp'
import type { HubData } from './types'
import { undoChange } from './undo'

/** Rules that hold for any change that is undone, checked with made-up data. */

/** What the change being undone did to an item, and what was done to others before Undo was pressed. */
const BY_THE_CHANGE = ['left alone', 'edited', 'removed', 'added'] as const
const SINCE = ['edited since', 'removed since', 'added since'] as const
type Tag = (typeof BY_THE_CHANGE)[number] | (typeof SINCE)[number]

/** One list before the change, straight after it, when Undo is pressed, and as it should be once undone. */
function lists<T extends { id: string }>(item: fc.Arbitrary<T>, tags: readonly Tag[]) {
  return storiesOf(item, tags).map((stories) => {
    const pick = (which: Partial<Record<Tag, 'first' | 'second'>>) =>
      stories.flatMap((story) => {
        const version = which[story.tag]
        return version ? [story[version]] : []
      })
    const first = 'first'
    const second = 'second'
    const until = { 'left alone': first, 'edited since': first, 'removed since': first } as const
    return {
      before: pick({ ...until, edited: first, removed: first }),
      after: pick({ ...until, edited: second, added: second }),
      now: pick({ 'left alone': first, edited: second, added: second, 'edited since': second, 'added since': second }),
      undone: pick({
        'left alone': first,
        edited: first,
        removed: first,
        'edited since': second,
        'added since': second,
      }),
    }
  })
}

type Moment = 'before' | 'after' | 'now' | 'undone'
const moments = (tags: readonly Tag[]) =>
  fc
    .record({
      todos: lists(todo, tags),
      groups: lists(group, tags),
      money: lists(moneyEntry, tags),
      plans: lists(plan, tags),
      settings: fc.record({ first: settings, second: settings, tag: fc.constantFrom('left alone', 'edited', ...tags) }),
    })
    .map(({ todos, groups, money, plans, settings: { first, second, tag } }) => {
      const at = (moment: Moment): HubData => ({
        todos: todos[moment],
        groups: groups[moment],
        money: money[moment],
        plans: plans[moment],
        settings:
          tag === 'edited'
            ? moment === 'after' || moment === 'now'
              ? second
              : first
            : tag === 'edited since' && (moment === 'now' || moment === 'undone')
              ? second
              : first,
      })
      return { before: at('before'), after: at('after'), now: at('now'), undone: at('undone') }
    })

describe('undo', () => {
  it('pressed straight away puts everything back as it was', () =>
    fc.assert(
      fc.property(moments(BY_THE_CHANGE), ({ before, after }) => {
        expect(inOrder(undoChange(after, before, after))).toStrictEqual(inOrder(before))
      }),
    ))

  it('pressed later takes back only what its change touched, and keeps everything done since', () =>
    fc.assert(
      fc.property(moments([...BY_THE_CHANGE, ...SINCE]), ({ before, after, now, undone }) => {
        expect(inOrder(undoChange(now, before, after))).toStrictEqual(inOrder(undone))
      }),
    ))
})
