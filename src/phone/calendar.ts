import type { Plan } from '@/shared/data/types'
import { addDays, clockFromMinutes, fromIso, isoDate, type IsoDate } from '@/shared/dates'
import { ownerName, type Owner } from '@/shared/people'
import { planCount } from './summary'

/** The day's timeline runs from 06:00 to midnight. */
export const FIRST_HOUR = 6
export const LAST_HOUR = 24
/** The shortest a plan is drawn, in hours, so a quick one can still be read and tapped. */
const SHORTEST = 0.5
const MAX_DOTS = 3

/** The seven days of the week that holds `day`, Monday first. */
export function weekOf(day: IsoDate): IsoDate[] {
  const date = fromIso(day)
  const monday = addDays(date, -((date.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => isoDate(addDays(monday, i)))
}

/** What the week strip shows under a day: how many plans it has, and a dot for each of the first three. */
export interface DayDots {
  count: number
  /** `id` is the plan's, so each dot can be told from the next. */
  dots: { id: string; owner: Owner }[]
}

/** Every day that has plans. The dots follow the day's order: all-day plans first, then by start time. */
export function dotsByDay(plans: Plan[]): Map<IsoDate, DayDots> {
  const days = new Map<IsoDate, DayDots>()
  for (const plan of plans.toSorted((a, b) => (a.start ?? -1) - (b.start ?? -1))) {
    const { count, dots } = days.get(plan.date) ?? { count: 0, dots: [] }
    days.set(plan.date, {
      count: count + 1,
      dots: dots.length < MAX_DOTS ? [...dots, { id: plan.id, owner: plan.owner }] : dots,
    })
  }
  return days
}

/** The dots in words, for anyone who can't see their colours: "3 plans: Jaye, Both". */
export const dotsText = ({ count, dots }: DayDots) =>
  `${planCount(count)}: ${[...new Set(dots.map((dot) => dot.owner))].map((owner) => ownerName[owner]).join(', ')}`

export type TimedPlan = Plan & { start: number; end: number }

export const isTimed = (plan: Plan): plan is TimedPlan => plan.start !== undefined && plan.end !== undefined

/**
 * Timed plans as `placePlans` wants them, in hours. One that starts before the timeline is drawn at its top,
 * and none is drawn shorter than half an hour or past midnight.
 */
export const onTimeline = (plans: TimedPlan[]) =>
  plans.map((stored) => {
    const start = Math.min(Math.max(stored.start / 60, FIRST_HOUR), LAST_HOUR - SHORTEST)
    return { stored, title: stored.title, owner: stored.owner, start, end: Math.max(stored.end / 60, start + SHORTEST) }
  })

/**
 * The line under a plan's title. Side by side with another plan there is only room for the times,
 * and a tentative one gives up its end so that the word still fits.
 */
export function blockText(plan: TimedPlan, narrow: boolean): string {
  const start = clockFromMinutes(plan.start)
  const tentative = plan.tentative ? ' · tentative' : ''
  if (narrow && plan.tentative) return `${start}${tentative}`
  const times = `${start} to ${clockFromMinutes(plan.end)}`
  return narrow ? times : `${times} · ${ownerName[plan.owner]}${tentative}`
}
