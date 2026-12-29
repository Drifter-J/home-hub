import { describe, expect, it } from 'vitest'
import type { Plan as StoredPlan } from '@/shared/data/types'
import type { PlacedPlan } from '@/shared/lanes'
import { plansByDate, plansOn, progress, timePlacement, toGridPlans, type GridPlan } from './calendar'

const today = new Date(2027, 0, 14, 10, 0)
const stored = (id: string, date: string, start?: number, end?: number): StoredPlan => ({
  id,
  owner: 'jaye',
  title: id,
  date,
  start,
  end,
})
/** A plan as the grid draws it today, from its real start and end in hours. */
const placed = (title: string, start: number, end: number, width = 1, more?: number): PlacedPlan<GridPlan> => {
  const [plan] = toGridPlans([{ ...stored(title, '2027-01-14'), start: start * 60, end: end * 60 }])
  if (!plan) throw new Error('toGridPlans gave nothing back')
  return { plan, left: 0, width, more }
}

describe('plans on a day', () => {
  it('keeps only that day, all-day plans first, then by start time', () => {
    const plans = [
      stored('late', '2027-01-15', 600, 660),
      stored('early', '2027-01-15', 480, 540),
      stored('other day', '2027-01-16', 480, 540),
      stored('all day', '2027-01-15'),
      stored('also all day', '2027-01-15'),
    ]
    const byDate = plansByDate(plans)
    expect(plansOn(byDate, today, 1).map((p) => p.id)).toEqual(['all day', 'also all day', 'early', 'late'])
    expect(plansOn(byDate, today, 0)).toEqual([])
  })
})

describe('plans on the hour grid', () => {
  it('turns minutes into hours', () =>
    expect(toGridPlans([{ ...stored('a', '2027-01-14'), start: 570, end: 630 }])).toMatchObject([
      { start: 9.5, end: 10.5 },
    ]))

  it('pulls plans outside 07:00 to 22:00 to the edge, still half an hour tall', () => {
    expect(toGridPlans([{ ...stored('a', '2027-01-14'), start: 300, end: 360 }])).toMatchObject([
      { start: 7, end: 7.5 },
    ])
    expect(toGridPlans([{ ...stored('a', '2027-01-14'), start: 1350, end: 1410 }])).toMatchObject([
      { start: 21.5, end: 22 },
    ])
  })
})

describe('where a plan shows its time', () => {
  it('beside the title in a short, full-width plan today', () =>
    expect(timePlacement(placed('Gym class', 11, 12), 10)).toBe('beside'))

  it('below the title on other days, which have narrower columns', () =>
    expect(timePlacement(placed('Gym class', 11, 12), null)).toBe('below'))

  it('below the title in a plan an hour and a half long or more', () =>
    expect(timePlacement(placed('Gym class', 11, 12.5), 10)).toBe('below'))

  it('below a one-word title in a narrow slot', () =>
    expect(timePlacement(placed('Gym', 11, 12, 0.5), 10)).toBe('below'))

  it('nowhere when a long title needs both lines of a short, narrow slot', () =>
    expect(timePlacement(placed('Gym class', 11, 12, 0.5), 10)).toBe('hidden'))

  it('nowhere once the plan is over, or for a "+2" slot', () => {
    expect(timePlacement(placed('Gym', 8, 9), 10)).toBe('hidden')
    expect(timePlacement(placed('Gym', 11, 12, 0.18, 2), 10)).toBe('hidden')
  })
})

describe('how far along a plan is', () => {
  it('goes by the clock for a plan inside the grid', () => {
    expect(progress(placed('Gym', 11, 12), 10)).toBe('ahead')
    expect(progress(placed('Gym', 11, 12), 11.5)).toBe('current')
    expect(progress(placed('Gym', 11, 12), 12)).toBe('past')
  })

  it('goes by the real times of a plan after 22:00, not the bottom edge where it is drawn', () => {
    const late = placed('Night bus', 22.5, 23.5)
    expect(late.plan).toMatchObject({ start: 21.5, end: 22 })
    expect(progress(late, 22.25)).toBe('ahead')
    expect(timePlacement(late, 22.25)).toBe('beside')
    expect(progress(late, 23)).toBe('current')
    expect(progress(late, 23.5)).toBe('past')
  })

  it('is never over or under way on other days, or for a "+2" slot', () => {
    expect(progress(placed('Gym', 8, 9), null)).toBe('ahead')
    expect(progress(placed('Gym', 8, 9, 0.18, 2), 10)).toBe('ahead')
  })
})
