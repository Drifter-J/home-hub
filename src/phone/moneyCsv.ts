import { CURRENCY_CODES, balanceFor, effectFor, plainAmount } from '@/shared/data/money'
import type { MoneyEntry } from '@/shared/data/types'
import type { IsoDate } from '@/shared/dates'
import { PEOPLE, otherPerson, ownerName } from '@/shared/people'
import { categoryFor } from './categories'

/** One value. A name that starts like a formula gets a ' in front, so a spreadsheet shows it and doesn't run it. */
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/**
 * One group's entries as a spreadsheet, oldest first, laid out as Splitwise exports a group: a column for each
 * person says what they paid less their share, so above zero they are owed. The blank lines are Splitwise's too.
 * Each currency has its own total.
 */
export function moneyCsv(entries: MoneyEntry[], today: IsoDate): string {
  const rows = entries
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((entry) => {
      const { currency } = entry
      const [title, category] =
        entry.kind === 'payment'
          ? [`${ownerName[entry.from]} paid ${ownerName[otherPerson(entry.from)]}`, 'Payment']
          : [cell(entry.title), categoryFor(entry)]
      const effects = PEOPLE.map((person) => plainAmount(effectFor(entry, person), currency))
      return [entry.date, title, category, plainAmount(entry.pence, currency), currency, ...effects].join(',')
    })
  const heading = ['Date', 'Description', 'Category', 'Cost', 'Currency', ...PEOPLE.map((person) => ownerName[person])]
  const totals = CURRENCY_CODES.flatMap((currency) => {
    const same = entries.filter((entry) => entry.currency === currency)
    if (same.length === 0) return []
    const balances = PEOPLE.map((person) => plainAmount(balanceFor(same, person), currency))
    return [[today, 'Total balance', ' ', ' ', currency, ...balances].join(',')]
  })
  return [heading.join(','), '', ...rows, '', ...totals, ''].join('\n')
}

/** `japan-trip-2027-01-14.csv`. A name with no letters or numbers in it still gets one. */
export function csvName(group: string, today: IsoDate): string {
  const plain = group.toLocaleLowerCase('en-GB').match(/[\p{L}\p{N}]+/gu)
  return `${plain?.join('-') ?? 'group'}-${today}.csv`
}
