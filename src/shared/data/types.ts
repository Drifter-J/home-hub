import type { IsoDate } from '@/shared/dates'
import type { Owner, Person } from '@/shared/people'

/** A to-do is one person's, or an item on the shared Groceries list, which is saved as `shopping`. */
export type TodoList = Person | 'shopping'

export interface Todo {
  /** The same as its plan's when it is in the calendar, which is all that links the two: see `todos.ts`. */
  id: string
  list: TodoList
  title: string
  due?: IsoDate
  doneAt?: number
  /** When it was added, which is also its place on its list. Moving it changes this: see `moveTodo` in `todos.ts`. */
  createdAt: number
}

/** Whose phone an entry was added on, which need not be who paid. Missing when it isn't known. */
type AddedBy = Person

/** Yen and won have no smaller unit. How each is written and read is in `money.ts`. */
export type Currency = 'GBP' | 'EUR' | 'USD' | 'JPY' | 'KRW'

/** Costs kept apart from the ones at home, such as a trip. Home itself isn't saved: it is what has no group. */
export interface Group {
  id: string
  name: string
  /** What a new expense starts in. Any one can be in another. */
  currency: Currency
  createdAt: number
}

/** What an expense and a payment both have. */
interface InGroup {
  /** The id of its group. Missing for Home. */
  group?: string
  currency: Currency
}

/** What kind of cost an expense is. Anything that fits nowhere else is Etc. */
export type Category = 'Groceries' | 'Dining out' | 'Entertainment' | 'Bills' | 'Cleaning' | 'Etc'

export interface Expense extends InGroup {
  kind: 'expense'
  id: string
  date: IsoDate
  title: string
  /** All money is whole pence, or the smallest unit its currency has. */
  pence: number
  paidBy: Person
  /** What each person owes for this. Always adds up to `pence`. */
  shares: Record<Person, number>
  /** Only when someone chose it. Without one, it is guessed from the title: see `src/phone/categories.ts`. */
  category?: Category
  createdAt: number
  addedBy?: AddedBy
}

export interface Payment extends InGroup {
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
  groups: Group[]
  money: MoneyEntry[]
  plans: Plan[]
  settings: Settings
}
