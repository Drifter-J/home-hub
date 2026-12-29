import type { Plan as StoredPlan } from '@/shared/data/types'
import { addDays, isoDate, type IsoDate } from '@/shared/dates'
import type { Plan, PlacedPlan } from '@/shared/lanes'

/** The hour grid runs from 07:00 to 22:00. */
export const FIRST_HOUR = 7
export const LAST_HOUR = 22

/** The shortest plan drawn, in hours, so a plan pulled to the edge of the grid is still visible. */
const SHORTEST_DRAWN_HOURS = 0.5

/** Days counted from today: these three get the hour grid... */
export const GRID_DAYS = [0, 1, 2] as const
/** ...and these four are listed underneath, with only their first few plans. */
export const LIST_DAYS = [3, 4, 5, 6] as const

/** A plan this many hours long has room for its time on a second line, under the title. */
export const TALL_PLAN_HOURS = 1.5

export interface TimedPlan extends StoredPlan {
  start: number
  end: number
}

/** All-day plans have no start or end time. */
export const isTimed = (plan: StoredPlan): plan is TimedPlan => plan.start !== undefined && plan.end !== undefined

/** All-day plans first, then by start time. */
function byStartTime(a: StoredPlan, b: StoredPlan): number {
  if (a.start === undefined) return b.start === undefined ? 0 : -1
  if (b.start === undefined) return 1
  return a.start - b.start
}

/** Every plan under its date, from one pass over the list. Each day has all-day plans first, then by start time. */
export function plansByDate(plans: StoredPlan[]): Map<IsoDate, StoredPlan[]> {
  const byDate = new Map<IsoDate, StoredPlan[]>()
  for (const plan of plans) {
    const day = byDate.get(plan.date)
    if (day) day.push(plan)
    else byDate.set(plan.date, [plan])
  }
  for (const day of byDate.values()) day.sort(byStartTime)
  return byDate
}

/** The plans on the day `offset` days from `today`. */
export const plansOn = (byDate: Map<IsoDate, StoredPlan[]>, today: Date, offset: number): StoredPlan[] =>
  byDate.get(isoDate(addDays(today, offset))) ?? []

const clamp = (value: number, lowest: number, highest: number) => Math.min(Math.max(value, lowest), highest)

/** A plan on the hour grid. `start` and `end` say where it is drawn; `real` is the stored plan, with its true times. */
export interface GridPlan extends Plan {
  real: TimedPlan
}

/**
 * Turns stored minutes into the hours the grid draws. Plans outside the hours on show are pulled
 * to the edge, so nothing is silently dropped.
 */
export const toGridPlans = (plans: TimedPlan[]): GridPlan[] =>
  plans.map((plan) => ({
    real: plan,
    title: plan.title,
    owner: plan.owner,
    start: clamp(plan.start / 60, FIRST_HOUR, LAST_HOUR - SHORTEST_DRAWN_HOURS),
    end: clamp(plan.end / 60, FIRST_HOUR + SHORTEST_DRAWN_HOURS, LAST_HOUR),
  }))

/** How far along a plan is. Only today's plans can be over or under way. */
export type Progress = 'past' | 'current' | 'ahead'

/**
 * Goes by the plan's real times, not where it had to be drawn: a plan after 22:00 is drawn at the
 * bottom edge, and must not look finished before it starts. A "+2" slot stands for several plans,
 * so it is never over or under way. `now` is the hour of the day for today's column, and null for the other days.
 */
export function progress({ plan, more }: PlacedPlan<GridPlan>, now: number | null): Progress {
  if (more || now === null) return 'ahead'
  if (plan.real.end / 60 <= now) return 'past'
  return plan.real.start / 60 <= now ? 'current' : 'ahead'
}

/** Where a plan's start time goes: nowhere, after the title, or on its own line below it. */
export type TimePlacement = 'hidden' | 'beside' | 'below'

/** `now` is the hour of the day for today's column, and null for the other days. */
export function timePlacement(placed: PlacedPlan<GridPlan>, now: number | null): TimePlacement {
  const { plan, width, more } = placed
  const isToday = now !== null
  const isPast = progress(placed, now) === 'past'
  const isTall = plan.end - plan.start >= TALL_PLAN_HOURS
  const isNarrow = width < 1
  const titleCanWrap = plan.title.includes(' ')

  /* A "+2" slot stands for several plans, so it has no one time. A finished plan's time no longer matters. */
  if (more || isPast) return 'hidden'
  /* A long title in a short, narrow slot needs both lines, so the time gives way. */
  if (isNarrow && !isTall && titleCanWrap) return 'hidden'
  /* Only today's column is wide enough to fit the time beside the title. */
  return isTall || isNarrow || !isToday ? 'below' : 'beside'
}
