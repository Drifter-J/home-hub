import { describe, expect, it } from 'vitest'
import type { Plan as StoredPlan } from '@/shared/data/types'
import type { PlacedPlan } from '@/shared/lanes'
import { plansByDate, plansOn, timePlacement, toGridPlans } from './calendar'

const today = new Date(2027, 0, 14, 10, 0)
const stored = (id: string, date: string, start?: number, end?: number): StoredPlan => ({
  id,
  owner: 'jaye',
  title: id,
  date,
  start,
  end,
})
const placed = (title: string, start: number, end: number, width = 1, more?: number): PlacedPlan => ({
  plan: { title, owner: 'jaye', start, end },
  left: 0,
  width,
  more,
})

describe('plans on a day', () => {
  it('keeps only that day, all-day plans first, then by start time', () => {
    const plans = [
      stored('late', '2027-01-15', 600, 660),
      stored('early', '2027-01-15', 480, 540),
      stored('other day', '2027-01-16', 480, 540),
      stored('all day', '2027-01-15'),
    ]
    const byDate = plansByDate(plans)
    expect(plansOn(byDate, today, 1).map((p) => p.id)).toEqual(['all day', 'early', 'late'])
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
