import { daysBetween, format, fromIso, type IsoDate } from '@/shared/dates'
import type { Todo, TodoList } from './types'

/** The lists a to-do can be put on, in the order the phone shows them. */
export const LISTS: TodoList[] = ['shopping', 'meldee', 'jaye']

export const listName: Record<TodoList, string> = { meldee: 'Meldee', jaye: 'Jaye', shopping: 'Shopping' }

/** Shopping is shared, so it takes the colour for both. */
export const listColour: Record<TodoList, string> = {
  meldee: 'var(--person-1)',
  jaye: 'var(--person-2)',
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

/** The longest overdue first. */
export const dueTodayOrLate = (todos: Todo[], today: IsoDate) =>
  todos
    .filter((todo): todo is Todo & { due: IsoDate } => isOpen(todo) && todo.due !== undefined && todo.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due))
