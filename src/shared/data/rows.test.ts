import { describe, expect, it } from 'vitest'
import { EMPTY } from './parse'
import {
  changesBetween,
  queueWith,
  queueWithout,
  sameRow,
  type Change,
  groupFromRow,
  groupToRow,
  moneyFromRow,
  moneyToRow,
  rowToSend,
  planFromRow,
  planToRow,
  settingsFromRow,
  settingsToRow,
  todoFromRow,
  todoToRow,
  withAddedBy,
  withChanges,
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
const invited: Plan = { ...timed, id: '1'.repeat(24), tentative: true, google: 'open' }
const allDay: Plan = { id: 'd'.repeat(24), owner: 'jaye', title: 'Recycling', date: '2027-01-15' }
const expense: MoneyEntry = {
  kind: 'expense',
  id: 'e'.repeat(24),
  date: '2027-01-14',
  title: 'Groceries',
  pence: 3841,
  paidBy: 'jaye',
  shares: { meldee: 1920, jaye: 1921 },
  currency: 'GBP',
  createdAt: 1_799_999_000_000,
}
const payment: MoneyEntry = {
  kind: 'payment',
  id: 'f'.repeat(24),
  date: '2027-01-14',
  from: 'meldee',
  pence: 1920,
  currency: 'GBP',
  createdAt: 1_799_999_000_000,
}

describe('the category of an expense', () => {
  it('survives the trip to the database and back when someone chose it', () => {
    const chosen: MoneyEntry = { ...expense, category: 'Dining out' }
    expect(moneyFromRow(moneyToRow(chosen))).toEqual(chosen)
  })
  it('is empty in the database when it is only a guess, and for a payment', () => {
    expect(moneyToRow(expense).category).toBeNull()
    expect(moneyToRow(payment).category).toBeNull()
  })
  it('is only sent as empty when this phone had one, so it can’t wipe what the other phone chose', () => {
    const sent = (was: MoneyEntry[], is: MoneyEntry[]) => {
      const [change] = changesBetween({ ...EMPTY, money: was }, { ...EMPTY, money: is })
      return change?.kind === 'save' ? change.row : null
    }
    const chosen: MoneyEntry = { ...expense, category: 'Bills' }
    const dearer = { pence: 4000, shares: { meldee: 2000, jaye: 2000 } }
    expect(sent([], [expense])).not.toHaveProperty('category')
    expect(sent([], [payment])).not.toHaveProperty('category')
    expect(sent([expense], [{ ...expense, ...dearer }])).not.toHaveProperty('category')
    expect(sent([chosen], [{ ...chosen, ...dearer }])).toHaveProperty('category', 'Bills')
    /* Undo of the choice. */
    expect(sent([chosen], [expense])).toHaveProperty('category', null)
  })
  it('is still taken away when the expense is edited again before that was sent', () => {
    const chosen: MoneyEntry = { ...expense, category: 'Bills' }
    const undone = { ...EMPTY, money: [expense] }
    const renamed = { ...EMPTY, money: [{ ...expense, title: 'Lidl' }] }
    const waiting = queueWith([], changesBetween({ ...EMPTY, money: [chosen] }, undone))
    expect(queueWith(waiting, changesBetween(undone, renamed))).toMatchObject([
      { row: { title: 'Lidl', category: null } },
    ])
  })
  it('stays as the database has it when a waiting change says nothing of it', () => {
    const chosen: HubData = { ...EMPTY, money: [{ ...expense, category: 'Bills' }] }
    const { category: _unknown, ...row } = moneyToRow({ ...expense, title: 'Lidl' })
    const change: Change = { table: 'money', kind: 'save', id: expense.id, row }
    expect(withChanges(chosen, [change]).money).toEqual([{ ...expense, title: 'Lidl', category: 'Bills' }])
  })
  it('is dropped when it isn’t one we know, and the expense still shows', () =>
    expect(moneyFromRow({ ...moneyToRow(expense), category: 'Travel' })).toEqual(expense))
})

describe('the currency of an entry', () => {
  it('always goes with the amount, so the two can’t come from different phones', () => {
    const renamed = { ...EMPTY, money: [{ ...expense, title: 'Lidl' }] }
    const changes = changesBetween({ ...EMPTY, money: [expense] }, renamed)
    expect(changes).toMatchObject([{ row: { pence: 3841, currency: 'GBP' } }])
  })
  it('is pounds when the database has none, as for every entry before there were others', () =>
    expect(moneyFromRow({ ...moneyToRow(expense), currency: null })).toEqual(expense))
})

describe('who added a money entry', () => {
  const members = [
    { user_id: 'u1', role: 'jaye' },
    { user_id: 'u2', role: 'meldee' },
  ]
  const addedBy = (created_by: unknown) => {
    const [row] = withAddedBy([{ ...moneyToRow(expense), created_by }], members)
    return moneyFromRow(row)?.addedBy
  }
  it('comes from the account the database noted, whoever paid', () => {
    expect(addedBy('u1')).toBe('jaye')
    expect(addedBy('u2')).toBe('meldee')
  })
  it('is left out when the account is gone, and the entry still shows', () => {
    expect(addedBy(null)).toBeUndefined()
    expect(moneyFromRow(withAddedBy([moneyToRow(expense)], null)[0])).toEqual(expense)
    expect(withAddedBy(['not a row'], members)).toEqual(['not a row'])
  })
  it('is kept while the entry waits to be sent, and never sent', () => {
    const row = moneyToRow({ ...expense, addedBy: 'jaye' })
    expect(moneyFromRow(row)?.addedBy).toBe('jaye')
    expect(rowToSend({ table: 'money', kind: 'save', id: expense.id, row })).not.toHaveProperty('added_by')
    expect(rowToSend({ table: 'todos', kind: 'save', id: todo.id, row: todoToRow(todo) })).toEqual(todoToRow(todo))
  })
})

describe('database rows', () => {
  it('every kind of item survives the trip there and back', () => {
    expect(todoFromRow(todoToRow(todo))).toEqual(todo)
    expect(todoFromRow(todoToRow(bare))).toEqual(bare)
    expect(planFromRow(planToRow(timed))).toEqual(timed)
    expect(planFromRow(planToRow(allDay))).toEqual(allDay)
    expect(planFromRow(planToRow(invited))).toEqual(invited)
    expect(moneyFromRow(moneyToRow(expense))).toEqual(expense)
    expect(moneyFromRow(moneyToRow(payment))).toEqual(payment)
    const trip = { id: '2'.repeat(24), name: 'Japan trip', currency: 'JPY', createdAt: 1_799_999_000_000 } as const
    expect(groupFromRow(groupToRow(trip))).toEqual(trip)
    expect(groupFromRow({ ...groupToRow(trip), currency: 'XYZ' })).toBeNull()
    for (const entry of [expense, payment]) {
      const abroad: MoneyEntry = { ...entry, group: trip.id, currency: 'JPY' }
      expect(moneyFromRow(moneyToRow(abroad))).toEqual(abroad)
    }
    expect(settingsFromRow(settingsToRow(EMPTY.settings))).toEqual(EMPTY.settings)
  })
  it('reads the time format the database sends back', () =>
    expect(todoFromRow({ ...todoToRow(bare), created_at: '2027-01-14T10:20:00.123456+00:00' })?.createdAt).toBe(
      Date.UTC(2027, 0, 14, 10, 20, 0, 123),
    ))
  it('refuses a damaged row', () => {
    expect(todoFromRow({ id: 'x', list: 'nobody' })).toBeNull()
    expect(moneyFromRow({ ...moneyToRow(expense), share_jaye: 5 })).toBeNull()
    for (const read of [todoFromRow, planFromRow, moneyFromRow, groupFromRow, settingsFromRow])
      expect(read(null)).toBeNull()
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
  it('sends nothing for copies with the same values', () => {
    const copied = { ...before, todos: before.todos.map((t) => ({ ...t })), settings: { ...before.settings } }
    expect(changesBetween(before, copied)).toEqual([])
  })
  it('sends a copy whose values changed', () => {
    const copied = before.todos.map((t) => (t.id === bare.id ? { ...t, title: 'Six eggs' } : { ...t }))
    expect(changesBetween(before, { ...before, todos: copied }).map((c) => c.id)).toEqual([bare.id])
  })
  it('compares rows by value, in any key order', () => {
    expect(sameRow({ a: 1, b: [{ c: null }] }, { b: [{ c: null }], a: 1 })).toBe(true)
    expect(sameRow({ a: 1 }, { a: 1, b: undefined })).toBe(false)
    expect(sameRow([1, 2], [2, 1])).toBe(false)
    expect(sameRow({ a: null }, { a: undefined })).toBe(false)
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

describe('the queue of changes waiting to send', () => {
  const save = (id: string, title: string): Change => ({ table: 'todos', kind: 'save', id, row: { id, title } })

  it('keeps one waiting change per item, the newest', () => {
    const first = save('a', 'one')
    const other = save('b', 'other')
    const second = save('a', 'two')
    expect(queueWith([first, other], [second])).toEqual([second, other])
  })

  it('does not drop a newer edit made while the first was being sent', () => {
    const sending = save('a', 'one')
    const other = save('b', 'other')
    /* While `sending` is on its way, the same item is edited again and replaces it in the queue. */
    const queue = queueWith([sending, other], [save('a', 'two')])
    const after = queueWithout(queue, sending)
    expect(after.map((c) => (c.kind === 'save' ? c.row.title : ''))).toEqual(['two', 'other'])
  })

  it('sends only the save when a delete still waiting is undone', () => {
    const gone: Change = { table: 'todos', kind: 'delete', id: 'a' }
    expect(queueWith([gone], [save('a', 'back')])).toEqual([save('a', 'back')])
  })

  it('sends a group before what is in it, and deletes it after, whatever was changed offline', () => {
    const group = { id: 'g', name: 'Trip', currency: 'JPY', createdAt: 1 } as const
    const inside: MoneyEntry = { ...expense, group: 'g', currency: 'JPY' }
    const steps: HubData[] = [
      EMPTY,
      { ...EMPTY, groups: [group] },
      { ...EMPTY, groups: [group], money: [inside] },
      { ...EMPTY, groups: [{ ...group, name: 'Japan' }], money: [inside] },
    ]
    const queued = steps
      .slice(1)
      .reduce<Change[]>((queue, after, i) => queueWith(queue, changesBetween(steps[i] ?? EMPTY, after)), [])
    expect(queued.map((change) => change.table)).toEqual(['groups', 'money'])
    expect(queued[0]).toHaveProperty('row.name', 'Japan')
    const full: HubData = { ...EMPTY, groups: [group], money: [inside] }
    const emptied = { ...full, money: [] }
    const renamed = { ...full, groups: [{ ...group, name: 'Japan' }] }
    const gone = [
      [full, renamed],
      [renamed, { ...renamed, money: [] }],
      [emptied, EMPTY],
    ].reduce<Change[]>((queue, [was, is]) => queueWith(queue, changesBetween(was ?? EMPTY, is ?? EMPTY)), [])
    expect(gone.map((change) => [change.table, change.kind])).toEqual([
      ['money', 'delete'],
      ['groups', 'delete'],
    ])
  })

  it('removes exactly the change that was sent', () => {
    const sent = save('a', 'one')
    const other = save('b', 'other')
    expect(queueWithout([sent, other], sent)).toEqual([other])
  })

  it('treats the same id in different lists as different items', () => {
    const todo = save('a', 'todo')
    const plan: Change = { table: 'plans', kind: 'delete', id: 'a' }
    expect(queueWith([todo], [plan])).toEqual([todo, plan])
  })
})

describe('data fetched while changes were landing', () => {
  /* The fetch read the database before these landed, so it brings back the old title, or nothing. */
  const fetched: HubData = { ...EMPTY, todos: [bare] }
  const ours: Change = { table: 'todos', kind: 'save', id: bare.id, row: todoToRow({ ...bare, title: 'Ours' }) }
  const theirs: Change = { table: 'todos', kind: 'save', id: todo.id, row: todoToRow(todo) }

  it('keeps a change of ours that was saved meanwhile', () =>
    expect(withChanges(fetched, [ours]).todos.map((t) => t.title)).toEqual(['Ours']))

  it('keeps a row from the other phone that arrived meanwhile', () =>
    expect(withChanges(fetched, [theirs]).todos.map((t) => t.id)).toEqual([bare.id, todo.id]))

  it('keeps a delete that landed meanwhile', () =>
    expect(withChanges(fetched, [{ table: 'todos', kind: 'delete', id: bare.id }]).todos).toEqual([]))

  it('lets the later change win', () => {
    const later: Change = { ...ours, row: todoToRow({ ...bare, title: 'Later' }) }
    expect(withChanges(fetched, [ours, later]).todos.map((t) => t.title)).toEqual(['Later'])
  })

  it('takes new settings', () => {
    const settings = { ...EMPTY.settings, wakeMinutes: 45 }
    const change: Change = { table: 'settings', kind: 'save', id: 'settings', row: settingsToRow(settings) }
    expect(withChanges(fetched, [change]).settings).toEqual(settings)
  })

  it('keeps the settings it has if a saved change to them is damaged', () => {
    const damaged = JSON.parse('{"table":"settings","kind":"save","id":"settings","row":null}') as Change
    expect(withChanges(fetched, [damaged]).settings).toBe(fetched.settings)
  })
})
