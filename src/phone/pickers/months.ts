import { addDays, daysBetween, format, fromIso, isoDate, type IsoDate } from '@/shared/dates'

/** The month that holds `day`: its days in order, and how many empty places come before the 1st in a week that starts on Monday. */
export function monthDays(day: IsoDate): { blanks: number; days: IsoDate[] } {
  const date = fromIso(day)
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  return {
    blanks: (first.getDay() + 6) % 7,
    days: Array.from({ length }, (_, index) => isoDate(addDays(first, index))),
  }
}

export const shiftDay = (day: IsoDate, by: number): IsoDate => isoDate(addDays(fromIso(day), by))

/** The same day in another month, or that month's last day when it is shorter: 31 January to 28 February. */
export function shiftMonth(day: IsoDate, by: number): IsoDate {
  const date = fromIso(day)
  const length = new Date(date.getFullYear(), date.getMonth() + by + 1, 0).getDate()
  return isoDate(new Date(date.getFullYear(), date.getMonth() + by, Math.min(date.getDate(), length)))
}

/** "Tuesday 29 December": always with the month, and with the year when it isn't this one. */
export function dateText(day: IsoDate, today: IsoDate) {
  const words = format(fromIso(day), { weekday: 'long', day: 'numeric', month: 'long' })
  const year = day.slice(0, 4)
  return year === today.slice(0, 4) ? words : `${words} ${year}`
}

/** "Today" or "Tomorrow", for a day that near. */
export function nearName(day: IsoDate, today: IsoDate): string | null {
  const days = daysBetween(today, day)
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : null
}
