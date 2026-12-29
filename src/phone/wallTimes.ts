import type { OnPeriod } from '@/shared/data/types'

/** A key for each wall time. Two can be the same, just after "Add a time" is tapped twice, so repeats are counted. */
export function withKeys(periods: OnPeriod[]): { period: OnPeriod; key: string }[] {
  const seen = new Map<string, number>()
  return periods.map((period) => {
    const times = `${period.from}-${period.to}`
    const earlier = seen.get(times) ?? 0
    seen.set(times, earlier + 1)
    return { period, key: `${times}-${earlier}` }
  })
}
