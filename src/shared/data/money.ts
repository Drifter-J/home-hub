import { otherPerson, type Person } from '@/shared/people'
import type { Category, Currency, Expense, MoneyEntry } from './types'

/**
 * All sums are in whole pence, or the smallest unit another currency has, so nothing is ever lost to rounding.
 * Sums in different currencies are never added together or converted.
 */

interface CurrencyFacts {
  name: string
  /** As in "Cost in pounds". */
  plural: string
  symbol: string
  /** How many figures come after the point. */
  digits: 0 | 2
}
/** In the order they are offered. The database allows these and no others. */
export const CURRENCIES: Record<Currency, CurrencyFacts> = {
  GBP: { name: 'British pound', plural: 'pounds', symbol: '£', digits: 2 },
  EUR: { name: 'Euro', plural: 'euros', symbol: '€', digits: 2 },
  USD: { name: 'US dollar', plural: 'dollars', symbol: '$', digits: 2 },
  JPY: { name: 'Japanese yen', plural: 'yen', symbol: '¥', digits: 0 },
  KRW: { name: 'Korean won', plural: 'won', symbol: '₩', digits: 0 },
}
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[]

export const isCurrency = (value: unknown): value is Currency => CURRENCY_CODES.some((code) => code === value)

/** In the order they are offered. The database allows these and no others. */
export const CATEGORIES: Category[] = ['Groceries', 'Dining out', 'Entertainment', 'Bills', 'Cleaning', 'Etc']

export const isCategory = (value: unknown): value is Category => CATEGORIES.some((category) => category === value)

/** Splits in half. An odd penny goes to the person who paid. */
export function splitEqually(pence: number, paidBy: Person): Expense['shares'] {
  const half = Math.floor(pence / 2)
  const shares = { meldee: half, jaye: half }
  shares[paidBy] += pence - half * 2
  return shares
}

/** The payer covers nothing; the other person owes it all. */
export function owedInFull(pence: number, paidBy: Person): Expense['shares'] {
  const shares = { meldee: 0, jaye: 0 }
  shares[otherPerson(paidBy)] = pence
  return shares
}

/** What this one entry adds to the amount `person` is owed. Negative means they owe. */
export function effectFor(entry: MoneyEntry, person: Person): number {
  const other = otherPerson(person)
  if (entry.kind === 'payment') return entry.from === person ? entry.pence : -entry.pence
  return entry.paidBy === person ? entry.shares[other] : -entry.shares[person]
}

/** How much `person` is owed overall, for entries in one currency. Negative means they owe the other. */
export const balanceFor = (entries: MoneyEntry[], person: Person) =>
  entries.reduce((sum, entry) => sum + effectFor(entry, person), 0)

/** What `person` is owed in each currency that isn't settled, in the order currencies are offered. */
export function balancesFor(entries: MoneyEntry[], person: Person): [currency: Currency, pence: number][] {
  return CURRENCY_CODES.map((code): [Currency, number] => [
    code,
    balanceFor(
      entries.filter((entry) => entry.currency === code),
      person,
    ),
  ]).filter(([, pence]) => pence !== 0)
}

/** Entries under their month (`2026-12`), newest first in both, from one pass over the list. */
export function byMonth(entries: MoneyEntry[]): [month: string, entries: MoneyEntry[]][] {
  const months = new Map<string, MoneyEntry[]>()
  for (const entry of entries.toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)) {
    const month = entry.date.slice(0, 7)
    const listed = months.get(month)
    if (listed) listed.push(entry)
    else months.set(month, [entry])
  }
  return [...months]
}

const UNTIDY = /[£€$¥₩\s]/g
/** `1,250`: a comma with three figures after it. */
const THOUSANDS = /,(?=\d{3}(?!\d))/g
/** `38,40`, as receipts abroad write it. */
const DECIMAL_COMMA = /,(?=\d{1,2}$)/
/** Without the marks people leave in. A comma left over is a slip, and is refused with whatever it is in. */
const tidy = (text: string) => text.replace(UNTIDY, '').replace(THOUSANDS, '').replace(DECIMAL_COMMA, '.')
const DECIMAL = /^(\d{1,7})(?:\.(\d{1,2}))?$/
const WHOLE = /^\d{1,9}$/

/** Reads what someone typed, such as `38.4` or `£1,250`. Returns null if it isn't an amount in that currency. */
export function parseAmount(text: string, currency: Currency = 'GBP'): number | null {
  const clean = tidy(text)
  if (CURRENCIES[currency].digits === 0) return WHOLE.test(clean) ? Number(clean) || null : null
  const match = DECIMAL.exec(clean)
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) || null
}

/** Like `parseAmount`, but nothing at all is allowed too, as one person's share can be zero. */
export const parseShare = (text: string, currency: Currency = 'GBP'): number | null =>
  /^0+(\.0{1,2})?$/.test(tidy(text)) ? 0 : parseAmount(text, currency)

/** A plain number, as a field or a spreadsheet takes it: `1250.00`, or `48000` in yen. A debt keeps its minus sign. */
export const plainAmount = (pence: number, currency: Currency = 'GBP') => {
  const { digits } = CURRENCIES[currency]
  return (pence / 10 ** digits).toFixed(digits)
}

/** An amount in words' company, such as `£1,250.00` or `¥48,000`. Always without a minus: the words say who owes. */
export function formatPence(pence: number, currency: Currency = 'GBP') {
  const { symbol, digits } = CURRENCIES[currency]
  const [whole = '', rest] = plainAmount(Math.abs(pence), currency).split('.')
  return `${symbol}${Number(whole).toLocaleString('en-GB')}${digits === 0 ? '' : `.${rest}`}`
}
