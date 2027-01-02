import type { OnPeriod } from '@/shared/data/types'
import { hourAfter, withStart } from './pickers/times'

/**
 * A key for each row of wall times, from its place in the list. The times themselves can't be the key: two rows
 * can show the same times, and a time changes while its row is in use, which would make React replace the row
 * under the person's finger. Nothing is left behind when a row is removed, because a row keeps no time of its own.
 */
export const withKeys = (periods: OnPeriod[]): { period: OnPeriod; key: string }[] =>
  periods.map((period, index) => ({ period, key: `row-${index}` }))

/**
 * `period` with another From. Until moves to an hour after it, unless someone chose another Until that still comes
 * after it. Each is saved by itself, so nothing says who set an Until: one an hour after From, as a new time has, counts
 * as not chosen.
 */
export function withFrom({ from, to }: OnPeriod, newFrom: number): OnPeriod {
  const { start, end } = withStart({ start: from, end: to, endChosen: to !== hourAfter(from) }, newFrom)
  return { from: start, to: end }
}

/** `period` with another Until. 00:00 is midnight at the end of the day, as it is when From puts it there. */
export const withUntil = (period: OnPeriod, until: number): OnPeriod => ({ ...period, to: until || 24 * 60 })
