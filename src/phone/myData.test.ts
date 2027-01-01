import { expect, it } from 'vitest'
import { EMPTY } from '@/shared/data/parse'
import type { HubData } from '@/shared/data/types'
import { myData } from './myData'

const shares = { meldee: 2400, jaye: 2400 }
const trip = { group: 'g', currency: 'JPY' } as const
const HUB: HubData = {
  ...EMPTY,
  todos: [
    { id: 'a', list: 'jaye', title: 'Water the plants', due: '2027-01-15', createdAt: 0, doneAt: 1000 },
    { id: 'b', list: 'shopping', title: 'Oat milk', createdAt: 0 },
    { id: 'c', list: 'meldee', title: 'Only for Mel', createdAt: 0 },
  ],
  plans: [
    { id: 'd', owner: 'jaye', title: 'Dentist', date: '2027-01-14', start: 600, end: 1440, google: 'open' },
    { id: 'e', owner: 'both', title: 'Trip', date: '2027-01-16', tentative: true },
    { id: 'f', owner: 'meldee', title: 'Only for Mel', date: '2027-01-14' },
  ],
  groups: [{ id: 'g', name: 'Japan', currency: 'JPY', createdAt: 0 }],
  money: [
    {
      kind: 'expense',
      id: 'h',
      date: '2027-01-10',
      title: 'Ramen',
      pence: 4800,
      paidBy: 'meldee',
      shares,
      ...trip,
      createdAt: 0,
    },
    {
      kind: 'payment',
      id: 'i',
      date: '2027-01-11',
      from: 'jaye',
      pence: 1050,
      currency: 'GBP',
      createdAt: 0,
      addedBy: 'jaye',
    },
  ],
  settings: { wallTimes: [{ from: 450, to: 540 }], wakeMinutes: 10 },
}
const START = '1970-01-01T00:00:00.000Z'

it('holds everything of one person’s and everything shared, as the app shows it', () => {
  expect(JSON.parse(myData(HUB, 'jaye', 'someone@example.com', new Date(0)))).toEqual({
    exportedAt: START,
    account: { name: 'Jay', email: 'someone@example.com' },
    todos: [
      { list: 'Jay', title: 'Water the plants', due: '2027-01-15', addedAt: START, doneAt: '1970-01-01T00:00:01.000Z' },
      { list: 'Shopping', title: 'Oat milk', addedAt: START },
    ],
    plans: [
      { who: 'Jay', title: 'Dentist', date: '2027-01-14', start: '10:00', end: '00:00', inGoogleCalendar: true },
      { who: 'Both', title: 'Trip', date: '2027-01-16', tentative: true, inGoogleCalendar: false },
    ],
    groups: [{ name: 'Japan', currency: 'JPY', addedAt: START }],
    money: [
      {
        kind: 'expense',
        title: 'Ramen',
        paidBy: 'Mel',
        shares: { Mel: '2400', Jay: '2400' },
        date: '2027-01-10',
        amount: '4800',
        currency: 'JPY',
        group: 'Japan',
        addedAt: START,
      },
      {
        kind: 'payment',
        from: 'Jay',
        date: '2027-01-11',
        amount: '10.50',
        currency: 'GBP',
        group: 'Home',
        addedBy: 'Jay',
        addedAt: START,
      },
    ],
    wallScreen: { onTimes: [{ from: '07:30', until: '09:00' }], staysOnForMinutes: 10 },
  })
})

it('leaves out the other person’s own things, whoever asks', () => {
  for (const [me, other] of [
    ['jaye', 'Only for Mel'],
    ['meldee', 'Dentist'],
  ] as const)
    expect(myData(HUB, me, null, new Date(0))).not.toContain(other)
})
