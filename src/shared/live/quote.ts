import { format } from '@/shared/dates'

/**
 * The wall's quote of the day. The `quote` server function hands out one a day, by the date in London,
 * and keeps the key for API Ninjas to itself. Their free allowance is small, so the wall asks as seldom as it can.
 */
export interface Quote {
  quote: string
  author: string
}

/** Their terms ask for this wherever a quote is shown. */
export const QUOTE_CREDIT = 'Quotes by API Ninjas'

/** After a request fails, how long before another may be made. Each one can spend some of the allowance. */
export const QUOTE_RETRY_MS = 30 * 60_000 // 30 min
/**
 * How long after midnight the first request waits. The server goes by its own clock, and if that were a little
 * behind this one, it would hand out yesterday's quote again and the wall would keep it all day.
 */
export const AFTER_MIDNIGHT_MS = 60_000 // 1 min

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** The function's answer, checked. Anything but a quote and its author counts as missing. */
export function parseQuote(answer: unknown): Quote | null {
  if (typeof answer !== 'object' || answer === null) return null
  const { quote, author } = answer as Record<string, unknown>
  return text(quote) && text(author) ? { quote: text(quote), author: text(author) } : null
}

/** The day in London, which is when the quote changes, whatever the device's own time zone. */
export const londonDay = (at: Date) => format(at, { timeZone: 'Europe/London', dateStyle: 'short' })

/** How long to wait before asking, given when a request last failed. Never longer than the wait after a failure. */
export function untilAsk(now: Date, failedAt: number): number {
  const sinceMidnight =
    londonDay(new Date(now.getTime() - AFTER_MIDNIGHT_MS)) === londonDay(now) ? 0 : AFTER_MIDNIGHT_MS
  return Math.min(QUOTE_RETRY_MS, Math.max(sinceMidnight, failedAt + QUOTE_RETRY_MS - now.getTime()))
}

/**
 * The card has room for two lines of 38px, which hold 75 characters even in capitals. A quote may be up to 110,
 * so longer ones step down: to 30px, where two lines hold 90, then to 26px on three lines, which hold any 110.
 * Counted in characters as a person sees them, as the server counts. The sizes are in `src/wall/wall.css`.
 */
export type QuoteLength = 'short' | 'medium' | 'long'
const SHORT = 75
const MEDIUM = 90
export function quoteLength(quote: string): QuoteLength {
  const characters = [...quote].length
  if (characters <= SHORT) return 'short'
  return characters <= MEDIUM ? 'medium' : 'long'
}
