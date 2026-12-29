import type { IsoDate } from '@/shared/dates'
import type { Owner, Person } from '@/shared/people'

export type TodoList = Owner | 'shopping'

export interface Todo {
  id: string
  list: TodoList
  title: string
  due?: IsoDate
  doneAt?: number
  createdAt: number
}

export interface Expense {
  kind: 'expense'
  id: string
  date: IsoDate
  title: string
  /** All money is whole pence. */
  pence: number
  paidBy: Person
  /** What each person owes for this. Always adds up to `pence`. */
  shares: Record<Person, number>
  createdAt: number
}

export interface Payment {
  kind: 'payment'
  id: string
  date: IsoDate
  from: Person
  pence: number
  createdAt: number
}

export type MoneyEntry = Expense | Payment

export interface Plan {
  id: string
  owner: Owner
  title: string
  date: IsoDate
  /** Minutes after midnight. Missing for an all-day plan. */
  start?: number
  end?: number
}

/** Minutes after midnight. `to` is the first minute the wall is off again. */
export interface OnPeriod {
  from: number
  to: number
}

export interface Settings {
  wallTimes: OnPeriod[]
  wakeMinutes: number
}

export interface HubData {
  todos: Todo[]
  money: MoneyEntry[]
  plans: Plan[]
  settings: Settings
}
