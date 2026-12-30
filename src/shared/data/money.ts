import { otherPerson, type Person } from '@/shared/people'
import type { Category, Expense, MoneyEntry } from './types'

/** All sums are in whole pence, so nothing is ever lost to rounding. */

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

/** How much `person` is owed overall. Negative means they owe the other. */
export const balanceFor = (entries: MoneyEntry[], person: Person) =>
  entries.reduce((sum, entry) => sum + effectFor(entry, person), 0)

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

/** Reads what someone typed, such as `38.4` or `£1,250`. Returns null if it isn't an amount. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[£,\s]/g, '')
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(clean)
  if (!match) return null
  const pence = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return pence > 0 ? pence : null
}

/** Like `parseAmount`, but nothing at all is allowed too, as one person's share can be zero. */
export const parseShare = (text: string): number | null =>
  /^0+(\.0{1,2})?$/.test(text.replace(/[£,\s]/g, '')) ? 0 : parseAmount(text)

/** An amount as someone would type it, such as `1250.00`, to put in a field. */
export const typedPence = (pence: number) => formatPence(pence).slice(1).replaceAll(',', '')

export const formatPence = (pence: number) =>
  `£${Math.floor(Math.abs(pence) / 100).toLocaleString('en-GB')}.${String(Math.abs(pence) % 100).padStart(2, '0')}`
