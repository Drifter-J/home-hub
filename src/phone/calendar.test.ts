import { describe, expect, it } from 'vitest'
import type { Plan } from '@/shared/data/types'
import type { Owner } from '@/shared/people'
import { blockText, dotsByDay, dotsText, isTimed, onTimeline, weekOf, type DayDots, type TimedPlan } from './calendar'

const plan = (owner: Plan['owner'], date: string, start?: number, end?: number): Plan => ({
  id: `${owner}-${date}-${start}`,
  title: 'Plan',
  owner,
  date,
  ...(start !== undefined && { start, end: end ?? start + 60 }),
})
const owners = (day: DayDots | undefined) => day && { count: day.count, dots: day.dots.map((dot) => dot.owner) }
const dots = (...list: Owner[]) => list.map((owner, index) => ({ id: String(index), owner }))
const timed = (start: number, end: number, rest: Partial<Plan> = {}): TimedPlan => ({
  ...plan('meldee', '2027-01-14'),
  start,
  end,
  ...rest,
})

describe('the week strip', () => {
  it('starts on Monday, whichever day is chosen', () => {
    expect(weekOf('2027-01-14')).toEqual(weekOf('2027-01-17'))
    expect(weekOf('2027-01-17').at(0)).toBe('2027-01-11')
    expect(weekOf('2027-01-11').at(-1)).toBe('2027-01-17')
  })
  it('runs across a new year', () => expect(weekOf('2027-01-01').at(0)).toBe('2026-12-28'))

  it('gives each day a dot per plan, in the day’s order, all-day plans first', () => {
    const days = dotsByDay([
      plan('both', '2027-01-14', 1140),
      plan('meldee', '2027-01-14', 840),
      plan('jaye', '2027-01-14'),
      plan('jaye', '2027-01-16', 600),
    ])
    expect(owners(days.get('2027-01-14'))).toEqual({ count: 3, dots: ['jaye', 'meldee', 'both'] })
    expect(owners(days.get('2027-01-16'))).toEqual({ count: 1, dots: ['jaye'] })
    expect(days.get('2027-01-15')).toBeUndefined()
  })
  it('stops at three dots but still counts every plan', () => {
    const busy = [480, 540, 600, 660, 720].map((start) => plan('jaye', '2027-01-14', start))
    expect(owners(dotsByDay(busy).get('2027-01-14'))).toEqual({ count: 5, dots: ['jaye', 'jaye', 'jaye'] })
  })
  it('says the dots in words, naming each person once', () => {
    expect(dotsText({ count: 1, dots: dots('both') })).toBe('1 plan: Both')
    expect(dotsText({ count: 4, dots: dots('jaye', 'meldee', 'jaye') })).toBe('4 plans: Jaye, Meldee')
  })
})

describe('the day’s timeline', () => {
  it('tells timed plans from all-day ones', () => {
    expect(isTimed(plan('jaye', '2027-01-14', 600))).toBe(true)
    expect(isTimed(plan('jaye', '2027-01-14'))).toBe(false)
  })
  it('places a plan by its hours', () => {
    const [placed] = onTimeline([timed(840, 930)])
    expect(placed).toMatchObject({ start: 14, end: 15.5, owner: 'meldee', title: 'Plan' })
  })
  it('draws an early plan at the top', () =>
    expect(onTimeline([timed(300, 330)])[0]).toMatchObject({ start: 6, end: 6.5 }))
  it('keeps a part-early plan’s real end', () =>
    expect(onTimeline([timed(300, 480)])[0]).toMatchObject({ start: 6, end: 8 }))
  it('never draws a plan shorter than half an hour', () =>
    expect(onTimeline([timed(600, 610)])[0]).toMatchObject({ start: 10, end: 10.5 }))
  it('keeps the last plan of the day above midnight', () =>
    expect(onTimeline([timed(1425, 1439)])[0]).toMatchObject({ start: 23.5, end: 24 }))

  it('writes the times and whose plan it is', () => {
    expect(blockText(timed(840, 900), false)).toBe('14:00 to 15:00 · Meldee')
    expect(blockText(timed(1320, 1440, { owner: 'both' }), false)).toBe('22:00 to 00:00 · Both')
  })
  it('says tentative in words', () =>
    expect(blockText(timed(720, 840, { tentative: true }), false)).toBe('12:00 to 14:00 · Meldee · tentative'))
  it('keeps to the times beside a clashing plan, and still says tentative', () => {
    expect(blockText(timed(720, 840), true)).toBe('12:00 to 14:00')
    expect(blockText(timed(720, 840, { tentative: true }), true)).toBe('12:00 · tentative')
  })
})
