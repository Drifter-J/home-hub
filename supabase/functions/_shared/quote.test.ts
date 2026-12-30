import { describe, expect, it } from 'vitest'
import {
  CATEGORIES,
  isShort,
  LONGEST,
  londonDate,
  MOST_TRIES,
  pickCategory,
  quoteFor,
  QuoteError,
  quoteUrl,
  readQuote,
  type Quote,
  type QuoteStore,
} from './quote.ts'

const DAY = '2027-01-14'
const short = { quote: 'Well done is better than well said.', author: 'A. Writer' }
const long = { quote: 'x'.repeat(LONGEST + 1), author: 'A. Writer' }

/** A pretend database: one quote a day, and the first one saved stays. */
function pretendStore(rows: Record<string, Quote> = {}) {
  const store: QuoteStore = {
    saved: async (date) => rows[date] ?? null,
    keep: async (date, quote) => void (rows[date] ??= quote),
  }
  return { store, rows }
}
/** A pretend API Ninjas that gives these answers in turn, and notes each category it was asked for. */
function pretendApi(...answers: unknown[]) {
  const asked: string[] = []
  const ask = async (category: string) => {
    asked.push(category)
    const next = answers.shift()
    if (next instanceof Error) throw next
    return next
  }
  return { ask, asked }
}

describe('choosing a category', () => {
  it('picks one of ours, across the whole range', () => {
    expect(pickCategory(() => 0)).toBe('wisdom')
    expect(pickCategory(() => 0.999)).toBe('leadership')
    expect(CATEGORIES).toContain(pickCategory())
  })
  it('stays in range if the random number is exactly one', () => {
    expect(pickCategory(() => 1)).toBe('leadership')
  })
  it('asks for one category, and never for more than one quote', () => {
    expect(quoteUrl('courage')).toBe('https://api.api-ninjas.com/v2/randomquotes?categories=courage')
  })
})

describe('reading their answer', () => {
  it('takes the quote and author from the first item', () => {
    expect(readQuote([{ ...short, work: 'A Book', categories: ['wisdom'] }])).toEqual(short)
  })
  it('tidies spaces, line breaks and quotation marks around the text', () => {
    expect(readQuote([{ quote: '  “Stay\n  curious.”  ', author: ' A.  Writer ' }])).toEqual({
      quote: 'Stay curious.',
      author: 'A. Writer',
    })
  })
  it('keeps quotation marks inside the text', () => {
    expect(readQuote([{ quote: 'Say "yes" more.', author: 'A. Writer' }])?.quote).toBe('Say "yes" more.')
  })
  it('says Unknown when there is no author', () => {
    expect(readQuote([{ quote: short.quote, author: '' }])?.author).toBe('Unknown')
    expect(readQuote([{ quote: short.quote }])?.author).toBe('Unknown')
  })
  it.each([
    ['nothing', undefined],
    ['an empty list', []],
    ['an error, not a list', { error: 'Invalid API Key.' }],
    ['a list of something else', ['words']],
    ['an item with no quote', [{ author: 'A. Writer' }]],
    ['a quote that is not text', [{ quote: 42, author: 'A. Writer' }]],
    ['a quote of only spaces', [{ quote: '   ', author: 'A. Writer' }]],
  ])('refuses %s', (_, body) => {
    expect(readQuote(body)).toBeNull()
  })
})

describe('short enough for the wall', () => {
  it(`allows up to ${LONGEST} characters and no more`, () => {
    expect(isShort({ quote: 'x'.repeat(LONGEST), author: '' })).toBe(true)
    expect(isShort(long)).toBe(false)
  })
  it('counts a character as a person sees it', () => {
    expect(isShort({ quote: '𝒙'.repeat(LONGEST), author: '' })).toBe(true)
  })
})

describe('the day in London', () => {
  it('changes at midnight there, not in UTC', () => {
    expect(londonDate(Date.parse('2027-01-14T23:59:00Z'))).toBe('2027-01-14')
    expect(londonDate(Date.parse('2027-07-14T23:30:00Z'))).toBe('2027-07-15')
  })
})

describe('the quote of the day', () => {
  it('gives the saved one without asking them', async () => {
    const { store } = pretendStore({ [DAY]: short })
    const api = pretendApi()
    expect(await quoteFor(DAY, store, api.ask)).toEqual(short)
    expect(api.asked).toEqual([])
  })
  it('asks once, saves a short one and gives it', async () => {
    const { store, rows } = pretendStore()
    const api = pretendApi([short])
    expect(await quoteFor(DAY, store, api.ask, () => 0)).toEqual(short)
    expect(api.asked).toEqual(['wisdom'])
    expect(rows[DAY]).toEqual(short)
  })
  it('asks again until one is short enough', async () => {
    const { store, rows } = pretendStore()
    const api = pretendApi([long], 'not a list', [short])
    expect(await quoteFor(DAY, store, api.ask)).toEqual(short)
    expect(api.asked).toHaveLength(3)
    expect(rows[DAY]).toEqual(short)
  })
  it(`gives up after ${MOST_TRIES} long ones, and saves nothing`, async () => {
    const { store, rows } = pretendStore()
    const api = pretendApi(...Array.from({ length: MOST_TRIES + 3 }, () => [long]))
    expect(await quoteFor(DAY, store, api.ask)).toBeNull()
    expect(api.asked).toHaveLength(MOST_TRIES)
    expect(rows).toEqual({})
  })
  it('stops at the first failed call, and saves nothing', async () => {
    const { store, rows } = pretendStore()
    const api = pretendApi(new QuoteError('API Ninjas answered 429'), [short])
    await expect(quoteFor(DAY, store, api.ask)).rejects.toThrow(QuoteError)
    expect(api.asked).toHaveLength(1)
    expect(rows).toEqual({})
  })
  it('gives the one saved first when two requests arrive together', async () => {
    const other = { quote: 'Begin anywhere.', author: 'B. Writer' }
    const { store, rows } = pretendStore()
    /* The other request saves its quote while this one is still asking. */
    const ask = async () => {
      rows[DAY] = other
      return [short]
    }
    expect(await quoteFor(DAY, store, ask)).toEqual(other)
    expect(rows[DAY]).toEqual(other)
  })
})
