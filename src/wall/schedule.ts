import type { OnPeriod } from '@/shared/data/types'
import { minuteOfDay } from '@/shared/dates'

/** `wokenAt` is when someone last touched the wall outside its usual times. */
export function isWallOn(now: Date, periods: OnPeriod[], wakeMinutes: number, wokenAt: Date | null = null): boolean {
  const minute = minuteOfDay(now)
  if (periods.some((p) => minute >= p.from && minute < p.to)) return true
  if (!wokenAt) return false
  const since = now.getTime() - wokenAt.getTime()
  return since >= 0 && since < wakeMinutes * 60_000
}
