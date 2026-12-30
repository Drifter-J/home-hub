import { balanceFor, effectFor } from '@/shared/data/money'
import type { MoneyEntry } from '@/shared/data/types'
import type { IsoDate } from '@/shared/dates'
import { PEOPLE, otherPerson, ownerName } from '@/shared/people'
import { categoryOf } from './categories'

/** `1920` pence as `19.20`, with no pound sign or commas, so a spreadsheet reads it as a number. */
const pounds = (pence: number) => (pence / 100).toFixed(2)

/** One value. A name that starts like a formula gets a ' in front, so a spreadsheet shows it and doesn't run it. */
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/**
 * Every entry as a spreadsheet, oldest first, laid out as Splitwise exports a group: a column for each person
 * says what they paid less their share, so above zero they are owed. The blank lines are Splitwise's too.
 */
export function moneyCsv(entries: MoneyEntry[], today: IsoDate): string {
  const rows = entries
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((entry) => {
      const [title, category] =
        entry.kind === 'payment'
          ? [`${ownerName[entry.from]} paid ${ownerName[otherPerson(entry.from)]}`, 'Payment']
          : [cell(entry.title), categoryOf(entry.title)]
      const effects = PEOPLE.map((person) => pounds(effectFor(entry, person)))
      return [entry.date, title, category, pounds(entry.pence), 'GBP', ...effects].join(',')
    })
  const heading = ['Date', 'Description', 'Category', 'Cost', 'Currency', ...PEOPLE.map((person) => ownerName[person])]
  const totals = PEOPLE.map((person) => pounds(balanceFor(entries, person)))
  const total = [today, 'Total balance', ' ', ' ', 'GBP', ...totals]
  return [heading.join(','), '', ...rows, '', total.join(','), ''].join('\n')
}
