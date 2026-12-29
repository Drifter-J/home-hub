import { newId, updateHub } from '@/shared/data/store'
import type { HubData, MoneyEntry, Plan, Settings, Todo } from '@/shared/data/types'

/**
 * Every change to saved data goes through here. Each returns a function that undoes it.
 * `false` means the phone could not save, so the screen can say so.
 */
type Undo = () => void
const NOT_SAVED = 'Couldn’t save on this phone'

function change(apply: (old: HubData) => HubData, onFail: (message: string) => void): Undo {
  let before: HubData | undefined
  let after: HubData | undefined
  const saved = updateHub((old) => {
    before = old
    after = apply(old)
    return after
  })
  if (!saved) onFail(NOT_SAVED)
  /* Undo puts back only the part that changed. It is offered for a few seconds only. */
  return () => {
    const [was, became] = [before, after]
    if (was && became) updateHub((now) => restore(now, was, became))
  }
}

function restore(now: HubData, before: HubData, after: HubData): HubData {
  return {
    todos: before.todos === after.todos ? now.todos : before.todos,
    money: before.money === after.money ? now.money : before.money,
    plans: before.plans === after.plans ? now.plans : before.plans,
    settings: before.settings === after.settings ? now.settings : before.settings,
  }
}

type Fail = (message: string) => void
const put = <T extends { id: string }>(items: T[], item: T) =>
  items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item]
const without = <T extends { id: string }>(items: T[], id: string) => items.filter((i) => i.id !== id)

export const saveTodo = (todo: Omit<Todo, 'id' | 'createdAt'> & Partial<Pick<Todo, 'id' | 'createdAt'>>, fail: Fail) =>
  change((d) => ({ ...d, todos: put(d.todos, { id: newId(), createdAt: Date.now(), ...todo }) }), fail)
export const deleteTodo = (id: string, fail: Fail) => change((d) => ({ ...d, todos: without(d.todos, id) }), fail)
export const tickTodo = (id: string, done: boolean, fail: Fail) =>
  change(
    (d) => ({
      ...d,
      todos: d.todos.map((t) => {
        if (t.id !== id) return t
        const { doneAt: _old, ...open } = t
        return done ? { ...open, doneAt: Date.now() } : open
      }),
    }),
    fail,
  )

type NewEntry = MoneyEntry extends infer E ? (E extends MoneyEntry ? Omit<E, 'id' | 'createdAt'> : never) : never
export const addMoney = (entry: NewEntry, fail: Fail) =>
  change((d) => ({ ...d, money: [...d.money, { ...entry, id: newId(), createdAt: Date.now() }] }), fail)
export const deleteMoney = (id: string, fail: Fail) => change((d) => ({ ...d, money: without(d.money, id) }), fail)

export const savePlan = (plan: Omit<Plan, 'id'> & { id?: string }, fail: Fail) =>
  change((d) => ({ ...d, plans: put(d.plans, { id: newId(), ...plan }) }), fail)
export const deletePlan = (id: string, fail: Fail) => change((d) => ({ ...d, plans: without(d.plans, id) }), fail)

export const saveSettings = (settings: Settings, fail: Fail) => change((d) => ({ ...d, settings }), fail)
