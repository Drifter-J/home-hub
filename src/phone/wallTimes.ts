import type { OnPeriod } from '@/shared/data/types'

/**
 * A key for each row of wall times, from its place in the list. The times themselves can't be the key: they
 * change as they are typed, and React would then replace the row while someone is moving to its next field.
 * Nothing is left behind when a row is removed, because each field in a row is keyed by the time it shows.
 */
export const withKeys = (periods: OnPeriod[]): { period: OnPeriod; key: string }[] =>
  periods.map((period, index) => ({ period, key: `row-${index}` }))
