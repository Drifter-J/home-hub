import { describe, expect, it } from 'vitest'
import { addEntry, gapMessage, readLog } from './healthLog'
import { clock, placePlans, type Plan } from '@/shared/lanes'
import { USUAL_WALL_TIMES } from '@/shared/data/parse'
import { isWallOn } from './schedule'
import { shareRoom } from './shareRoom'
import { defaultRotation, fitScale, nextRotation, parseRotation } from './stage'

const at = (h: number, m: number, s = 0) => new Date(2027, 0, 14, h, m, s)
const plan = (title: string, start: number, end: number): Plan => ({ title, start, end, owner: 'jay' })

describe('wall times', () => {
  it.each([
    [7, 29, false],
    [7, 30, true],
    [8, 59, true],
    [9, 0, false],
    [17, 29, false],
    [17, 30, true],
    [19, 0, false],
    [0, 0, false],
  ])('at %i:%i is on: %s', (h, m, on) => expect(isWallOn(at(h, m), USUAL_WALL_TIMES, 10)).toBe(on))

  it('stays on for ten minutes after someone wakes it', () => {
    expect(isWallOn(at(14, 9, 59), USUAL_WALL_TIMES, 10, at(14, 0))).toBe(true)
    expect(isWallOn(at(14, 10), USUAL_WALL_TIMES, 10, at(14, 0))).toBe(false)
    expect(isWallOn(at(14, 10), USUAL_WALL_TIMES, 30, at(14, 0))).toBe(true)
    expect(isWallOn(at(8, 0), [], 10)).toBe(false)
    /* One that ends before it starts is ignored. */
    expect(isWallOn(at(19, 30), [{ from: 20 * 60, to: 19 * 60 }], 10)).toBe(false)
  })

  it('ignores a wake time in the future, as after a clock change', () =>
    expect(isWallOn(at(14, 0), USUAL_WALL_TIMES, 10, at(15, 0))).toBe(false))
})

describe('rotation', () => {
  it('turns itself on a landscape screen only', () => {
    expect(defaultRotation(1920, 1080)).toBe(90)
    expect(defaultRotation(1080, 1920)).toBe(0)
  })
  it('fills a full HD screen exactly when turned', () => {
    expect(fitScale(1920, 1080, 90)).toBe(1)
    expect(fitScale(1920, 1080, 0)).toBeCloseTo(0.5625)
  })
  it('turns upright, one way, then the other', () =>
    expect(([0, 90, 270] as const).map(nextRotation)).toEqual([90, 270, 0]))
  it('ignores a rotation it does not know', () => expect(parseRotation('45')).toBeNull())
})

describe('room for to-dos', () => {
  /** A list of to-dos that are each as tall as the next. */
  const list = (length: number, height = 30) => Array.from({ length }, () => height)
  /* With a gap of 10, three to-dos of 30 take 110, and each one more takes 40. */
  it('shows three of each, whatever the room', () =>
    expect(shareRoom([list(8), list(2), list(0)], 10, 0)).toEqual([3, 2, 0]))
  it('gives one more to each in turn', () => {
    expect(shareRoom([list(8), list(8), list(8)], 10, 330 + 119)).toEqual([4, 4, 3])
    expect(shareRoom([list(8), list(8), list(8)], 10, 330 + 160)).toEqual([5, 4, 4])
  })
  it('gives what a short list leaves to the others', () =>
    expect(shareRoom([list(1), list(20), list(4)], 10, 30 + 110 + 110 + 200)).toEqual([1, 7, 4]))
  it('passes over a to-do too tall for what is left, and never skips to the one after it', () =>
    expect(shareRoom([[...list(3), 88, 30], list(8), []], 10, 220 + 97)).toEqual([3, 5, 0]))
})

describe('clashing plans', () => {
  it('gives a plan on its own the full width', () =>
    expect(placePlans([plan('a', 9, 10), plan('b', 10, 11)]).map((p) => p.width)).toEqual([1, 1]))
  it('puts two side by side', () =>
    expect(placePlans([plan('a', 18, 19), plan('b', 18.5, 19.5)]).map((p) => p.left)).toEqual([0, 0.5]))
  it('counts the third and fourth', () => {
    const placed = placePlans([
      plan('a', 9, 11),
      plan('b', 9, 11),
      plan('c', 9, 10),
      plan('d', 10, 11),
      plan('e', 9.5, 10.5),
    ])
    expect(placed.filter((p) => !p.more)).toHaveLength(2)
    expect(placed.find((p) => p.more)?.more).toBe(3)
  })
  it('reuses a column when two short plans follow each other beside a long one', () =>
    expect(placePlans([plan('long', 9, 12), plan('a', 9, 10), plan('b', 10, 11)]).every((p) => p.width === 0.5)).toBe(
      true,
    ))
  it('writes times properly', () => {
    expect(clock(9.5)).toBe('09:30')
    expect(clock(10 + 59.9 / 60)).toBe('11:00')
  })
})

describe('health log', () => {
  it('notices a pause but not an ordinary slow tick', () => {
    expect(gapMessage(0, 2_000)).toBeNull()
    expect(gapMessage(0, 30_000)).toBe('Paused for 30 s')
    expect(gapMessage(0, 3_600_000)).toBe('Paused for 60 min')
  })
  it('survives a damaged log', () => {
    expect(readLog('{oops')).toEqual([])
    expect(readLog('{"at":1}')).toEqual([])
    expect(readLog('[{"at":1,"what":"x"},{"at":"no"}]')).toEqual([{ at: 1, what: 'x' }])
  })
  it('does not grow for ever', () => {
    let log = readLog(null)
    for (let i = 0; i < 500; i++) log = addEntry(log, { at: i, what: 'x' })
    expect(log).toHaveLength(400)
    expect(log.at(-1)?.at).toBe(499)
  })
})
