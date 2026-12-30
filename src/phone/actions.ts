import { newId, updateHub } from '@/shared/data/store'
import type { Group, HubData, MoneyEntry, Plan, Settings, Todo } from '@/shared/data/types'
import { undoChange } from '@/shared/data/undo'

/**
 * Every change to saved data goes through here.
 *
 * `say` shows a short message. Give `done` to confirm the change with an Undo beside it.
 * If the phone could not save, it says so instead, and never claims success.
 */
type Say = (text: string, how?: (() => void) | 'failed') => void
const NOT_SAVED = 'Couldn’t save on this phone'

function change(apply: (old: HubData) => HubData, say: Say, done?: string) {
  let before: HubData | undefined
  let after: HubData | undefined
  const saved = updateHub((old) => {
    before = old
    after = apply(old)
    return after
  })
  if (!saved) return say(NOT_SAVED, 'failed')
  const [was, became] = [before, after]
  /* Undo takes back only what this change touched, so anything added since is kept. */
  if (done && was && became) say(done, () => void updateHub((now) => undoChange(now, was, became)))
}

const put = <T extends { id: string }>(items: T[], item: T) =>
  items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item]
const without = <T extends { id: string }>(items: T[], id: string) => items.filter((i) => i.id !== id)

export const saveTodo = (
  todo: Omit<Todo, 'id' | 'createdAt'> & Partial<Pick<Todo, 'id' | 'createdAt'>>,
  say: Say,
  done?: string,
) => change((d) => ({ ...d, todos: put(d.todos, { id: newId(), createdAt: Date.now(), ...todo }) }), say, done)
export const deleteTodo = (id: string, say: Say, done?: string) =>
  change((d) => ({ ...d, todos: without(d.todos, id) }), say, done)
export const tickTodo = (id: string, ticked: boolean, say: Say, done?: string) =>
  change(
    (d) => ({
      ...d,
      todos: d.todos.map((t) => {
        if (t.id !== id) return t
        const { doneAt: _old, ...open } = t
        return ticked ? { ...open, doneAt: Date.now() } : open
      }),
    }),
    say,
    done,
  )

type NewEntry = MoneyEntry extends infer E ? (E extends MoneyEntry ? Omit<E, 'id' | 'createdAt'> : never) : never
/** Adds an entry, or changes the one that has this `id`. */
export const saveMoney = (entry: NewEntry & Partial<Pick<MoneyEntry, 'id' | 'createdAt'>>, say: Say, done?: string) =>
  change((d) => ({ ...d, money: put(d.money, { id: newId(), createdAt: Date.now(), ...entry }) }), say, done)
export const deleteMoney = (id: string, say: Say, done?: string) =>
  change((d) => ({ ...d, money: without(d.money, id) }), say, done)

/** Adds a group, or changes the one that has this `id`. Returns its id, so the screen can show it. */
export function saveGroup(group: Omit<Group, 'id' | 'createdAt'> & Partial<Group>, say: Say, done?: string): string {
  const saved = { id: newId(), createdAt: Date.now(), ...group }
  change((d) => ({ ...d, groups: put(d.groups, saved) }), say, done)
  return saved.id
}
export const deleteGroup = (id: string, say: Say, done?: string) =>
  change((d) => ({ ...d, groups: without(d.groups, id) }), say, done)

export const savePlan = (plan: Omit<Plan, 'id'> & { id?: string }, say: Say, done?: string) =>
  change((d) => ({ ...d, plans: put(d.plans, { id: newId(), ...plan }) }), say, done)
export const deletePlan = (id: string, say: Say, done?: string) =>
  change((d) => ({ ...d, plans: without(d.plans, id) }), say, done)

export const saveSettings = (settings: Settings, say: Say, done?: string) =>
  change((d) => ({ ...d, settings }), say, done)
