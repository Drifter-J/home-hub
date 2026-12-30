import type { IsoDate } from '@/shared/dates'
import type { Owner, Person } from '@/shared/people'

/** A to-do is one person's, or an item on the shared shopping list. */
export type TodoList = Person | 'shopping'

export interface Todo {
  id: string
  list: TodoList
  title: string
  due?: IsoDate
  doneAt?: number
  createdAt: number
}

/** Whose phone an entry was added on, which need not be who paid. Missing when it isn't known. */
type AddedBy = Person

/** What kind of cost an expense is. Anything that fits nowhere else is Etc. */
export type Category = 'Groceries' | 'Dining out' | 'Entertainment' | 'Bills' | 'Cleaning' | 'Etc'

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
  /** Only when someone chose it. Without one, it is guessed from the title: see `src/phone/categories.ts`. */
  category?: Category
  createdAt: number
  addedBy?: AddedBy
}

export interface Payment {
  kind: 'payment'
  id: string
  date: IsoDate
  from: Person
  pence: number
  createdAt: number
  addedBy?: AddedBy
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
  /** Someone in the household has been invited and has not accepted yet. */
  tentative?: true
  /**
   * Set once the plan is in Google Calendar, and only by the sync. 'open': change anything here.
   * 'repeat': one day of a repeating plan, so not whose it is. 'locked': change it in Google.
   */
  google?: GoogleLink
}

export type GoogleLink = 'open' | 'repeat' | 'locked'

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
