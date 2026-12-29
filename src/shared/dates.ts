/** Days are stored as local `YYYY-MM-DD` text, so a plan never shifts with the time zone. */
export type IsoDate = string

const pad = (n: number) => String(n).padStart(2, '0')

export const isoDate = (date: Date): IsoDate =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const isIsoDate = (value: unknown): value is IsoDate =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(fromIso(value).getTime())

export function fromIso(iso: IsoDate): Date {
  const [y = NaN, m = NaN, d = NaN] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)

/** Whole days from `from` to `to`. Uses noon so clock changes can't make a day 23 or 25 hours. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const noon = (iso: IsoDate) => fromIso(iso).setHours(12)
  return Math.round((noon(to) - noon(from)) / 86_400_000)
}

const formatters = new Map<string, Intl.DateTimeFormat>()

/** Building a formatter is slow and the app only uses a handful of styles, so each is built once and kept. */
export function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  const style = JSON.stringify(options)
  let formatter = formatters.get(style)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', options)
    formatters.set(style, formatter)
  }
  return formatter.format(date)
}

/** Minutes after midnight to `09:30`. */
export const clockFromMinutes = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`

export const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes()
