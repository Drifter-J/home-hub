import { inLondon } from './events.ts'

/**
 * The wall's quote of the day, from API Ninjas. Plain rules only: nothing here touches the network or the database.
 *
 * Their free plan gives one quote a call, has no way to ask for a short one, and allows 100 calls an hour and
 * 3,000 a month. So one quote is kept per day, and a request never asks them more than MOST_TRIES times.
 */
export const CATEGORIES = ['wisdom', 'life', 'inspirational', 'success', 'happiness', 'courage', 'leadership'] as const
export type Category = (typeof CATEGORIES)[number]

/** Longer ones don't fit the wall's card. */
export const LONGEST = 110
export const MOST_TRIES = 5

export interface Quote {
  quote: string
  author: string
}

/** One category per request: when several are sent, they only answer with quotes that are in all of them. */
export const pickCategory = (random: () => number = Math.random): Category =>
  CATEGORIES[Math.min(Math.floor(random() * CATEGORIES.length), CATEGORIES.length - 1)] ?? CATEGORIES[0]

export const quoteUrl = (category: Category) => `https://api.api-ninjas.com/v2/randomquotes?categories=${category}`

/** Spaces and line breaks become one space, and quotation marks around the whole text go: the wall adds its own. */
const tidy = (text: unknown) =>
  typeof text === 'string'
    ? text
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^["“”]+|["“”]+$/g, '')
        .trim()
    : ''

/** The first quote in their answer, or nothing if the answer is not what they document. */
export function readQuote(body: unknown): Quote | null {
  const first: unknown = Array.isArray(body) ? body[0] : undefined
  if (typeof first !== 'object' || first === null) return null
  const { quote, author } = first as Record<string, unknown>
  const text = tidy(quote)
  return text ? { quote: text, author: tidy(author) || 'Unknown' } : null
}

/** Counted in characters as a person sees them, so an accent or a curly quote is one. */
export const isShort = (quote: Quote) => [...quote.quote].length <= LONGEST

/** The day in London, where the wall is. */
export const londonDate = (ms: number) => inLondon(ms).date

/** What the quote needs from the database. */
export interface QuoteStore {
  saved: (date: string) => Promise<Quote | null>
  /** Saves it unless the day already has one. */
  keep: (date: string, quote: Quote) => Promise<void>
}

/** They could not be reached, or refused. */
export class QuoteError extends Error {}

/**
 * The day's quote: the saved one, or a new short one, saved. Nothing if none of the tries was short enough.
 * A failed call stops at once and throws, so a fault on their side never uses up the allowance.
 */
export async function quoteFor(
  date: string,
  store: QuoteStore,
  ask: (category: Category) => Promise<unknown>,
  random: () => number = Math.random,
): Promise<Quote | null> {
  const saved = await store.saved(date)
  if (saved) return saved
  for (let tries = 0; tries < MOST_TRIES; tries++) {
    const quote = readQuote(await ask(pickCategory(random)))
    if (!quote || !isShort(quote)) continue
    await store.keep(date, quote)
    /* Read back: if two requests arrived together, both show the one that was saved first. */
    return (await store.saved(date)) ?? quote
  }
  return null
}
