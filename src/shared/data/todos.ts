import { daysBetween, format, fromIso, type IsoDate } from '@/shared/dates'
import type { Person } from '@/shared/people'
import type { Plan, Todo, TodoList } from './types'

/** The lists a to-do can be put on, in the order the phone shows them. */
export const LISTS: TodoList[] = ['shopping', 'mel', 'jay']

export const listName: Record<TodoList, string> = { mel: 'Mel', jay: 'Jay', shopping: 'Groceries' }

/** Groceries are shared, so they take the colour for both. */
export const listColour: Record<TodoList, string> = {
  mel: 'var(--person-1)',
  jay: 'var(--person-2)',
  shopping: 'var(--shared)',
}

export interface DueLabel {
  text: string
  late: boolean
}

export function dueLabel(due: IsoDate, today: IsoDate): DueLabel {
  const days = daysBetween(today, due)
  if (days < 0) return { text: days === -1 ? '1 day late' : `${-days} days late`, late: true }
  if (days === 0) return { text: 'Today', late: false }
  if (days === 1) return { text: 'Tomorrow', late: false }
  /* Always with the month, so a date never has to be worked out from a weekday alone. */
  return { text: format(fromIso(due), { weekday: 'short', day: 'numeric', month: 'short' }), late: false }
}

/** A finished to-do stays crossed out for the rest of that day, then drops off the list. */
export const doneToday = (todo: Todo, startOfToday: number) => todo.doneAt !== undefined && todo.doneAt >= startOfToday

export const isOpen = (todo: Todo) => todo.doneAt === undefined

/** Open first, by date with undated last; then what was finished today. */
export function forList(todos: Todo[], list: TodoList, startOfToday: number): Todo[] {
  const rank = (todo: Todo) => (isOpen(todo) ? 0 : 1)
  return todos
    .filter((todo) => todo.list === list && (isOpen(todo) || doneToday(todo, startOfToday)))
    .sort((a, b) => rank(a) - rank(b) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.createdAt - b.createdAt)
}

/** How many open to-dos on a list are past their day. One due today isn't late yet. */
export const lateCount = (todos: Todo[], list: TodoList, today: IsoDate) =>
  todos.filter((todo) => todo.list === list && isOpen(todo) && todo.due !== undefined && todo.due < today).length

/** The longest overdue first. */
export const dueTodayOrLate = (todos: Todo[], today: IsoDate) =>
  todos
    .filter((todo): todo is Todo & { due: IsoDate } => isOpen(todo) && todo.due !== undefined && todo.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due))

/* ------------------------------------------------------------------------------------------------
 * To-dos that are in the calendar
 *
 * A to-do and the plan it was put in the calendar as share one id, and nothing else says they belong together.
 * The plan is what the Google sync changes, so its title and day win wherever the to-do is shown. Items on the
 * Groceries list have no date, so they never have an event.
 * ---------------------------------------------------------------------------------------------- */

/** A to-do as the screens show it. `event` is its plan, while there is one. */
export interface ShownTodo extends Todo {
  event?: Plan
}

/** What the sync calls a private event, as its real name never leaves Google. */
const PRIVATE = 'Busy'

/** The to-do with its event's latest title and day. The same object when there is nothing new. */
function withLatest(todo: Todo, event: Plan): Todo {
  const title = event.google === 'locked' && event.title === PRIVATE ? todo.title : event.title
  return title === todo.title && event.date === todo.due ? todo : { ...todo, title, due: event.date }
}

const byId = (plans: Plan[]) => new Map(plans.map((plan) => [plan.id, plan]))

/** The plan a to-do is in the calendar as. */
const eventOf = (todo: Todo, events: Map<string, Plan>) => (todo.list === 'shopping' ? undefined : events.get(todo.id))

export function shownTodos(todos: Todo[], plans: Plan[]): ShownTodo[] {
  const events = byId(plans)
  return todos.map((todo) => {
    const event = eventOf(todo, events)
    return event ? { ...withLatest(todo, event), event } : todo
  })
}

/** The to-do to save, with what its event says now, so that it still says so if the event goes. */
export function caughtUp(todo: Todo, plans: Plan[]): Todo {
  const event = eventOf(todo, byId(plans))
  return event ? withLatest(todo, event) : todo
}

/**
 * The plan to save beside a to-do that is in the calendar. `was` is the to-do before the change. Its event stays on
 * the calendar it is on, and keeps its guest if it is for both, until the to-do moves to the other person's list.
 */
export function eventFor(
  { list, title, due }: { list: Person; title: string; due: IsoDate },
  times: Pick<Plan, 'start' | 'end'>,
  was?: ShownTodo,
): Omit<Plan, 'id'> {
  const { start: _start, end: _end, ...kept }: Partial<Plan> = was?.event ?? {}
  const stays = kept.owner === 'both' || was?.list === list
  return { ...kept, owner: (stays && kept.owner) || list, title, date: due, ...times }
}
