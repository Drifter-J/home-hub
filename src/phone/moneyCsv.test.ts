import { expect, it } from 'vitest'
import type { Expense } from '@/shared/data/types'
import { csvName, moneyCsv } from './moneyCsv'

const expense = (title: string, pence = 1000): Expense => {
  const shares = { meldee: Math.floor(pence / 2), jaye: Math.ceil(pence / 2) }
  return {
    kind: 'expense',
    currency: 'GBP',
    id: title,
    createdAt: 1,
    date: '2027-01-14',
    title,
    pence,
    paidBy: 'jaye',
    shares,
  }
}
const line = (title: string) =>
  moneyCsv([expense(title)], '2027-01-14')
    .split('\n')
    .slice(2, -3)
    .join('\n')

it.each([
  ['a quote mark', '12" pizza', '"12"" pizza"'],
  ['a new line', 'Milk\nBread', '"Milk\nBread"'],
  ['the start of a formula', '=SUM(A1:A9)', `'=SUM(A1:A9)`],
  ['a formula with a comma', '+A1,B1', `"'+A1,B1"`],
])('a name with %s stays one plain value', (_what, title, written) =>
  expect(line(title)).toContain(`2027-01-14,${written},`),
)

it('gives the odd penny to one person, so the two columns still cancel out', () =>
  expect(moneyCsv([expense('Milk', 3), expense('Bread', 125001)], '2027-01-14')).toContain(
    '2027-01-14,Total balance, , ,GBP,-625.01,625.01',
  ))

it('lists entries of one day in the order they were added', () => {
  const csv = moneyCsv([{ ...expense('Second'), createdAt: 2 }, expense('First')], '2027-01-14')
  expect(csv.indexOf('First')).toBeLessThan(csv.indexOf('Second'))
})

it('gives each currency its own total, and yen no pence', () => {
  const csv = moneyCsv([{ ...expense('Ryokan', 48000), currency: 'JPY' }, expense('Flights')], '2027-01-14')
  expect(csv).toContain('2027-01-14,Ryokan,Etc,48000,JPY,-24000,24000')
  expect(csv.split('\n').slice(-3)).toEqual([
    '2027-01-14,Total balance, , ,GBP,-5.00,5.00',
    '2027-01-14,Total balance, , ,JPY,-24000,24000',
    '',
  ])
})

it.each([
  ['Japan trip', 'japan-trip'],
  ['Côte d’Azur / 2027!', 'côte-d-azur-2027'],
  ['🎿', 'group'],
])('the file for %s is named after it', (group, name) =>
  expect(csvName(group, '2027-01-14')).toBe(`${name}-2027-01-14.csv`),
)
