import type { OnPeriod } from '@/shared/data/types'

/**
 * A key for each row of wall times, from its place in the list. The times themselves can't be the key: two rows
 * can show the same times, and a time changes while its row is in use, which would make React replace the row
 * under the person's finger. Nothing is left behind when a row is removed, because a row keeps no time of its own.
 */
export const withKeys = (periods: OnPeriod[]): { period: OnPeriod; key: string }[] =>
  periods.map((period, index) => ({ period, key: `row-${index}` }))
