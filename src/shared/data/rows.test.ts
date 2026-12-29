import { describe, expect, it } from 'vitest'
import { EMPTY } from './parse'
import {
  changesBetween,
  moneyFromRow,
  moneyToRow,
  planFromRow,
  planToRow,
  settingsFromRow,
  settingsToRow,
  todoFromRow,
  todoToRow,
  withRow,
} from './rows'
import type { HubData, MoneyEntry, Plan, Todo } from './types'

const todo: Todo = {
  id: 'a'.repeat(24),
  list: 'jaye',
  title: 'Clean',
  due: '2027-01-14',
  doneAt: 1_800_000_000_000,
  createdAt: 1_799_999_000_000,
}
const bare: Todo = { id: 'b'.repeat(24), list: 'shopping', title: 'Eggs', createdAt: 1_799_999_000_000 }
const timed: Plan = { id: 'c'.repeat(24), owner: 'both', title: 'Ramen', date: '2027-01-18', start: 1140, end: 1260 }
const allDay: Plan = { id: 'd'.repeat(24), owner: 'jaye', title: 'Recycling', date: '2027-01-15' }
const expense: MoneyEntry = {
  kind: 'expense',
  id: 'e'.repeat(24),
  date: '2027-01-14',
  title: 'Groceries',
  pence: 3841,
  paidBy: 'jaye',
  shares: { meldee: 1920, jaye: 1921 },
  createdAt: 1_799_999_000_000,
}
const payment: MoneyEntry = {
  kind: 'payment',
  id: 'f'.repeat(24),
  date: '2027-01-14',
  from: 'meldee',
  pence: 1920,
  createdAt: 1_799_999_000_000,
}

describe('database rows', () => {
  it('every kind of item survives the trip there and back', () => {
    expect(todoFromRow(todoToRow(todo))).toEqual(todo)
    expect(todoFromRow(todoToRow(bare))).toEqual(bare)
    expect(planFromRow(planToRow(timed))).toEqual(timed)
    expect(planFromRow(planToRow(allDay))).toEqual(allDay)
    expect(moneyFromRow(moneyToRow(expense))).toEqual(expense)
    expect(moneyFromRow(moneyToRow(payment))).toEqual(payment)
    expect(settingsFromRow(settingsToRow(EMPTY.settings))).toEqual(EMPTY.settings)
  })
  it('reads the time format the database sends back', () =>
    expect(todoFromRow({ ...todoToRow(bare), created_at: '2027-01-14T10:20:00.123456+00:00' })?.createdAt).toBe(
      Date.UTC(2027, 0, 14, 10, 20, 0, 123),
    ))
  it('refuses a damaged row', () => {
    expect(todoFromRow({ id: 'x', list: 'nobody' })).toBeNull()
    expect(moneyFromRow({ ...moneyToRow(expense), share_jaye: 5 })).toBeNull()
    expect(planFromRow(null)).toBeNull()
  })
})

describe('working out what changed', () => {
  const before: HubData = { ...EMPTY, todos: [todo, bare], plans: [timed], money: [expense] }
  it('sends nothing when nothing changed', () => expect(changesBetween(before, { ...before })).toEqual([]))
  it('sends only the item that changed', () => {
    const edited = { ...bare, title: 'Six eggs' }
    expect(changesBetween(before, { ...before, todos: [todo, edited] })).toEqual([
      { table: 'todos', kind: 'save', id: bare.id, row: todoToRow(edited) },
    ])
  })
  it('sends additions and removals', () => {
    const after = { ...before, todos: [todo], plans: [timed, allDay] }
    expect(changesBetween(before, after)).toEqual([
      { table: 'todos', kind: 'delete', id: bare.id },
      { table: 'plans', kind: 'save', id: allDay.id, row: planToRow(allDay) },
    ])
  })
  it('sends settings as one change', () => {
    const settings = { ...before.settings, wakeMinutes: 30 }
    expect(changesBetween(before, { ...before, settings })).toEqual([
      { table: 'settings', kind: 'save', id: 'settings', row: settingsToRow(settings) },
    ])
  })
})

describe('a row arriving from another device', () => {
  const data: HubData = { ...EMPTY, todos: [todo] }
  it('is added, replaced or removed', () => {
    expect(withRow(data, 'todos', bare.id, bare).todos).toEqual([todo, bare])
    expect(withRow(data, 'todos', todo.id, { ...todo, title: 'New' }).todos).toEqual([{ ...todo, title: 'New' }])
    expect(withRow(data, 'todos', todo.id, null).todos).toEqual([])
  })
  it('leaves the other lists as the same objects', () =>
    expect(withRow(data, 'todos', bare.id, bare).plans).toBe(data.plans))
})
