import { describe, expect, it } from 'vitest'
import { EMPTY } from './parse'
import type { HubData, MoneyEntry, Todo } from './types'
import { undoChange } from './undo'

const todo = (id: string, title = id): Todo => ({ id, list: 'jaye', title, createdAt: 1 })
const expense = (id: string): MoneyEntry => ({
  kind: 'expense',
  currency: 'GBP',
  id,
  date: '2027-01-14',
  title: id,
  pence: 100,
  paidBy: 'jaye',
  shares: { meldee: 50, jaye: 50 },
  createdAt: 1,
})
const ids = (items: { id: string }[]) => items.map((item) => item.id).sort()

describe('undo', () => {
  const a = todo('a')
  const b = todo('b')
  const before: HubData = { ...EMPTY, todos: [a, b] }

  it('takes back an addition and keeps what the other phone added meanwhile', () => {
    const mine = expense('mine')
    const after: HubData = { ...before, money: [mine] }
    /* Before Undo is pressed, the other phone's expense arrives. */
    const now: HubData = { ...after, money: [mine, expense('theirs')] }
    expect(ids(undoChange(now, before, after).money)).toEqual(['theirs'])
  })

  it('brings back a deleted item and keeps later additions', () => {
    const after: HubData = { ...before, todos: [a] }
    const now: HubData = { ...after, todos: [a, todo('c')] }
    expect(ids(undoChange(now, before, after).todos)).toEqual(['a', 'b', 'c'])
  })

  it('reverts an edit to that one item only', () => {
    const edited = { ...b, title: 'changed' }
    const after: HubData = { ...before, todos: [a, edited] }
    const aChangedElsewhere = { ...a, title: 'theirs' }
    const now: HubData = { ...after, todos: [aChangedElsewhere, edited] }
    const result = undoChange(now, before, after).todos
    expect(result.find((t) => t.id === 'b')?.title).toBe('b')
    expect(result.find((t) => t.id === 'a')?.title).toBe('theirs')
  })

  it('leaves untouched lists as the very same objects', () => {
    const after: HubData = { ...before, todos: [a] }
    const result = undoChange(after, before, after)
    expect(result.money).toBe(after.money)
    expect(result.plans).toBe(after.plans)
    expect(result.settings).toBe(after.settings)
  })

  it('changes nothing when a list was only copied', () => {
    const now: HubData = { ...before, todos: [a, b, todo('c')] }
    expect(undoChange(now, before, { ...before, todos: [a, b] }).todos).toBe(now.todos)
  })

  it('puts settings back only when settings were what changed', () => {
    const settings = { ...EMPTY.settings, wakeMinutes: 30 }
    expect(undoChange({ ...before, settings }, before, { ...before, settings }).settings).toBe(before.settings)
  })
})
