import * as fc from 'fast-check'
import { expect, it } from 'vitest'
import { LEAST_SHOWN, shareRoom } from './shareRoom'

/* As tall as a to-do can be drawn, from one line to two over a late badge. */
const heights = fc.array(fc.constantFrom(30, 52, 58, 60, 82, 88), { maxLength: 20 })
const cards = fc.record({ lists: fc.tuple(heights, heights, heights), gap: fc.nat(20), room: fc.nat(1300) })

/** The height the to-dos take when each list shows its first `counts` of them, with the spaces between. */
const total = (lists: number[][], counts: number[], gap: number) =>
  lists.reduce((sum, list, i) => {
    const shown = list.slice(0, counts[i])
    return sum + shown.reduce((all, height) => all + height, 0) + gap * Math.max(0, shown.length - 1)
  }, 0)

it('shows at least three of each list, and never more than there is room for', () =>
  fc.assert(
    fc.property(cards, ({ lists, gap, room }) => {
      const shown = shareRoom(lists, gap, room)
      const least = lists.map((list) => Math.min(LEAST_SHOWN, list.length))
      expect(shown.every((count, i) => count >= (least[i] ?? 0) && count <= (lists[i]?.length ?? 0))).toBe(true)
      expect(total(lists, shown, gap)).toBeLessThanOrEqual(Math.max(room, total(lists, least, gap)))
    }),
  ))

it('leaves a to-do out only when it was too tall for the room left at its turn', () =>
  fc.assert(
    fc.property(cards, ({ lists, gap, room }) => {
      const shown = shareRoom(lists, gap, room)
      const neededThen = lists.flatMap((list, i) => {
        const turn = (shown[i] ?? 0) + 1
        if (turn > list.length) return []
        /* The card as it stood then: the lists before this one had had as many turns, and those after it one fewer. */
        const then = shown.map((count, j) => (j === i ? turn : Math.min(count, j < i ? turn : turn - 1)))
        return [total(lists, then, gap)]
      })
      expect(neededThen.every((height) => height > room)).toBe(true)
    }),
  ))
