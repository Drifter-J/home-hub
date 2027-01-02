import * as fc from 'fast-check'
import { expect, it } from 'vitest'
import { listOf, todo } from '../../../tests/units/madeUp'
import { forList, isOpen, moveTodo } from './todos'
import type { Todo } from './types'

/* Times close together, so that there is often no room between two, and some are the same. */
const todos = listOf(
  fc.record({ made: todo, createdAt: fc.nat({ max: 12 }) }).map(({ made, createdAt }) => ({ ...made, createdAt })),
  12,
)
/** Any one of them, to any place, past either end included. */
const moves = fc
  .record({ todos, which: fc.nat(), place: fc.integer({ min: -2, max: 14 }), now: fc.nat({ max: 20 }) })
  .map(({ which, ...made }) => ({ ...made, moved: made.todos[which % made.todos.length] }))
  .filter((made): made is typeof made & { moved: Todo } => made.moved !== undefined)

const openIds = (from: Todo[], { list }: Todo) =>
  forList(from, list, 0)
    .filter(isOpen)
    .map(({ id }) => id)

it('moves an open to-do to the place asked for, and keeps the others in order', () =>
  fc.assert(
    fc.property(moves, (made) => {
      fc.pre(isOpen(made.moved))
      const others = openIds(made.todos, made.moved).filter((id) => id !== made.moved.id)
      const place = Math.min(Math.max(made.place, 0), others.length)
      const after = moveTodo(made.todos, made.moved.id, made.place, made.now)
      expect(openIds(after, made.moved)).toEqual(others.toSpliced(place, 0, made.moved.id))
      /* Otherwise it would be dropped as damaged when it is next read. */
      expect(after.every(({ createdAt }) => Number.isInteger(createdAt) && createdAt >= 0)).toBe(true)
    }),
  ))

it('changes nothing but when the open ones on that list were added', () =>
  fc.assert(
    fc.property(moves, ({ todos: before, moved, place, now }) => {
      const after = moveTodo(before, moved.id, place, now)
      const onList = (one: Todo) => isOpen(moved) && isOpen(one) && one.list === moved.list
      expect(after.map((one, i) => ({ ...one, createdAt: before[i]?.createdAt }))).toEqual(before)
      /* The very same objects, which is how the phone knows there is nothing to send. */
      expect(after.filter((one) => !before.includes(one)).every(onList)).toBe(true)
    }),
  ))

it('leaves the lists alone when the to-do has gone', () =>
  fc.assert(
    fc.property(todos, (made) => {
      expect(moveTodo(made, 'gone', 0, 20)).toBe(made)
    }),
  ))
