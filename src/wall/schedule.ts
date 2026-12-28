/** Minutes after midnight, local time. `to` is the first minute the wall is off again. */
export interface OnPeriod {
  from: number
  to: number
}

export const minutes = (hours: number, mins = 0) => hours * 60 + mins

export const USUAL_TIMES: OnPeriod[] = [
  { from: minutes(7, 30), to: minutes(9) },
  { from: minutes(17, 30), to: minutes(19) },
]

export const WAKE_MINUTES = 10

export const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes()

/** `wokenAt` is when someone last touched the wall outside its usual times. */
export function isWallOn(now: Date, periods: OnPeriod[], wokenAt: Date | null = null): boolean {
  const minute = minuteOfDay(now)
  if (periods.some((p) => minute >= p.from && minute < p.to)) return true
  if (!wokenAt) return false
  const since = now.getTime() - wokenAt.getTime()
  return since >= 0 && since < WAKE_MINUTES * 60_000
}
