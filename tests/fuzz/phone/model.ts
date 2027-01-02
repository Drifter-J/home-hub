import { OWNERS, PEOPLE, otherPerson, ownerName, type Owner, type Person } from '../../../src/shared/people.ts'

/**
 * What the random-tap test expects the phone to have saved, kept up to date as it taps. It is worked out here on
 * its own, from what was tapped, and never by the app's code: the two are compared after every action.
 *
 * Only who is who comes from the app (`src/shared/people.ts`), so a change of name there doesn't break this.
 */

export { OWNERS, PEOPLE, otherPerson, ownerName, type Owner, type Person }

export type IsoDate = string
export type TodoList = Person | 'shopping'
export type Currency = 'GBP' | 'EUR' | 'USD' | 'JPY' | 'KRW'
export type Category = 'Groceries' | 'Dining out' | 'Entertainment' | 'Bills' | 'Cleaning' | 'Etc'
export type Split = 'equal' | 'full' | 'amounts'
export type Tab = 'Home' | 'Calendar' | 'To-dos' | 'Money' | 'More'

export interface Todo {
  id: string
  list: TodoList
  title: string
  due?: IsoDate
  doneAt?: number
  createdAt: number
}

export interface Plan {
  id: string
  owner: Owner
  title: string
  date: IsoDate
  start?: number
  end?: number
}

export interface Group {
  id: string
  name: string
  currency: Currency
  createdAt: number
}

interface Entry {
  id: string
  date: IsoDate
  pence: number
  createdAt: number
  addedBy: Person
  group?: string
  currency: Currency
}
export interface Expense extends Entry {
  kind: 'expense'
  title: string
  paidBy: Person
  shares: Record<Person, number>
  category?: Category
}
export interface Payment extends Entry {
  kind: 'payment'
  from: Person
}
export type MoneyEntry = Expense | Payment

export interface OnPeriod {
  from: number
  to: number
}

/** The saved data, as `hub-data-v1` holds it. */
export interface Saved {
  todos: Todo[]
  groups: Group[]
  money: MoneyEntry[]
  plans: Plan[]
  settings: { wallTimes: OnPeriod[]; wakeMinutes: number }
}
type Lists = Pick<Saved, 'todos' | 'groups' | 'money' | 'plans'>

/** The moment every sequence starts at, by the browser's clock: a Thursday morning in winter, when London is on UTC. */
export const START = new Date('2027-01-14T10:20:00Z')
export const TODAY: IsoDate = '2027-01-14'

/** What a new item has until the phone has saved it and its real id and time can be read. */
export const NEW_ID = ''
export const NEW_TIME = -1

/** One thing that the message on screen offers to undo: the item as it is now, and as it was before. */
interface Undo {
  list: keyof Lists
  now?: { id: string }
  before?: { id: string }
}

export interface Model {
  saved: Saved
  me: Person
  /** The tab on screen, and the ones Back would go through to reach it. */
  tab: Tab
  history: Tab[]
  /** The day the Calendar shows. It goes back to today whenever the Calendar is opened. */
  day: IsoDate
  /** The group Money was last asked to show. Missing for Home. It may no longer exist, and Money then shows Home. */
  group?: { id: string }
  /** Everything Undo would take back, while its message may still be on screen. */
  undo?: Undo[]
  /** A list's open to-dos in the order one was just moved into, by id, until the times the phone gave them are read. */
  moved?: string[]
}

export const newModel = (me: Person): Model => ({
  saved: {
    todos: [],
    groups: [],
    money: [],
    plans: [],
    settings: {
      wallTimes: [
        { from: 7 * 60 + 30, to: 9 * 60 },
        { from: 17 * 60 + 30, to: 19 * 60 },
      ],
      wakeMinutes: 10,
    },
  },
  me,
  tab: 'Home',
  history: ['Home'],
  day: TODAY,
})

/* Changes. Each replaces an item with a new object, so that Undo can keep hold of the old one. */

function swap<K extends keyof Lists>(
  model: Model,
  list: K,
  before: Lists[K][number] | undefined,
  now?: Lists[K][number],
) {
  const kept = (model.saved[list] as { id: string }[]).filter((item) => item !== before)
  model.saved = { ...model.saved, [list]: now ? [...kept, now] : kept }
}

/** Adds `now`, changes `before` into `now`, or deletes `before`. With `undoable`, the app offers to take it back. */
export function change<K extends keyof Lists>(
  model: Model,
  list: K,
  before: Lists[K][number] | undefined,
  now: Lists[K][number] | undefined,
  undoable: boolean,
) {
  swap(model, list, before, now)
  if (undoable) model.undo = [{ list, before, now }]
}

/** Takes back the change Undo was offered for: only what it touched goes back, whatever has happened to it since. */
export function undo(model: Model) {
  for (const { list, before, now } of model.undo ?? []) {
    const id = now?.id ?? before?.id
    const kept = (model.saved[list] as { id: string }[]).filter((item) => item.id !== id)
    model.saved = { ...model.saved, [list]: before ? [...kept, before] : kept }
  }
  model.undo = undefined
}

/* To-dos that are in the calendar. Each shares its id with its plan, and is shown with the plan's title and day. */

/** The plan a to-do is in the calendar as, if it is. */
export const eventOf = (saved: Saved, todo: Todo): Plan | undefined =>
  todo.list === 'shopping' ? undefined : saved.plans.find((plan) => plan.id === todo.id)

/** A to-do as the screens should show it. It is also how it is saved once it is ticked, or its plan is deleted. */
export function asShown(saved: Saved, todo: Todo): Todo {
  const event = eventOf(saved, todo)
  return event ? { ...todo, title: event.title, due: event.date } : todo
}

/** Deletes a plan. The to-do that was in the calendar as it keeps the plan's title and day, and Undo takes back both. */
export function deletePlan(model: Model, plan: Plan) {
  const todo = model.saved.todos.find((one) => eventOf(model.saved, one) === plan)
  const kept = todo && asShown(model.saved, todo)
  change(model, 'plans', plan, undefined, true)
  if (!todo || !kept || (kept.title === todo.title && kept.due === todo.due)) return
  swap(model, 'todos', todo, kept)
  model.undo?.push({ list: 'todos', before: todo, now: kept })
}

/**
 * Fills in what only the phone knows: the id and time it gave a new item, and the moment a to-do was ticked.
 * A new item is matched to the one saved item the model hasn't seen. Anything else is left for the comparison to catch.
 */
export function learn(model: Model, saved: Saved) {
  /* Added together, so they have to have been given the same id. */
  const entered = model.saved.todos.find((todo) => todo.id === NEW_ID)
  const event = model.saved.plans.find((plan) => plan.id === NEW_ID)
  for (const list of ['todos', 'groups', 'money', 'plans'] as const) {
    const known = new Set(model.saved[list].map((item) => item.id))
    const unknown = saved[list].filter((item) => !known.has(item.id))
    for (const item of model.saved[list]) {
      const match = item.id === NEW_ID ? unknown[0] : undefined
      if (!match || unknown.length !== 1) continue
      item.id = match.id
      if ('createdAt' in item && 'createdAt' in match && sensibleTime(match.createdAt)) item.createdAt = match.createdAt
    }
  }
  if (entered && event) event.id = entered.id
  /* Only times that put the list in the order it was dragged into. Any others are left for the comparison to catch. */
  const times = (model.moved ?? []).map((id) => saved.todos.find((todo) => todo.id === id)?.createdAt ?? NaN)
  if (times.every((time, i) => time > (times[i - 1] ?? -1)))
    for (const [i, id] of (model.moved ?? []).entries()) {
      const todo = model.saved.todos.find((one) => one.id === id)
      /* A new object, as Undo keeps hold of the old one. */
      if (todo) swap(model, 'todos', todo, { ...todo, createdAt: times[i] ?? NaN })
    }
  model.moved = undefined
  for (const todo of model.saved.todos) {
    const doneAt = saved.todos.find((item) => item.id === todo.id)?.doneAt
    if (todo.doneAt === NEW_TIME && sensibleTime(doneAt)) todo.doneAt = doneAt
  }
}

/** A time the phone could have written during a sequence: after the start, and not hours after. */
const sensibleTime = (time: unknown): time is number =>
  typeof time === 'number' && time >= START.getTime() && time < START.getTime() + 3_600_000

/** The same data whatever order its lists are in, to compare the model with what was saved. */
export function inOrder(saved: Saved): Saved {
  const sorted = <T extends { id: string }>(items: T[]) => items.toSorted((a, b) => (a.id < b.id ? -1 : 1))
  return {
    ...saved,
    todos: sorted(saved.todos),
    groups: sorted(saved.groups),
    money: sorted(saved.money),
    plans: sorted(saved.plans),
  }
}

/* Dates. All arithmetic is in UTC, so a clock change can't move a day. */

const utc = (day: IsoDate) => new Date(`${day}T00:00:00Z`)
export const addDays = (day: IsoDate, days: number): IsoDate =>
  new Date(utc(day).getTime() + days * 86_400_000).toISOString().slice(0, 10)

/** Whole weeks from the week that holds `from` to the one that holds `to`. Weeks start on Monday. */
export function weeksBetween(from: IsoDate, to: IsoDate): number {
  const monday = (day: IsoDate) => utc(day).getTime() - ((utc(day).getUTCDay() + 6) % 7) * 86_400_000
  return Math.round((monday(to) - monday(from)) / (7 * 86_400_000))
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
/** "Thursday 14 January", as the Calendar names a day. */
export const dayWords = (day: IsoDate) => dayFormat.format(utc(day))

const two = (value: number) => String(value).padStart(2, '0')
/** Minutes after midnight as `09:30`. */
export const clock = (minutes: number) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`

/* Money. All sums are whole pence, or the smallest unit a currency has. */

export const CURRENCIES: Record<Currency, { name: string; plural: string; symbol: string; digits: 0 | 2 }> = {
  GBP: { name: 'British pound', plural: 'pounds', symbol: '£', digits: 2 },
  EUR: { name: 'Euro', plural: 'euros', symbol: '€', digits: 2 },
  USD: { name: 'US dollar', plural: 'dollars', symbol: '$', digits: 2 },
  JPY: { name: 'Japanese yen', plural: 'yen', symbol: '¥', digits: 0 },
  KRW: { name: 'Korean won', plural: 'won', symbol: '₩', digits: 0 },
}
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[]

/** What each person owes for an expense. With `amounts`, `share` is what the one who didn't pay owes. */
export function sharesFor(pence: number, paidBy: Person, split: Split, share: number): Record<Person, number> {
  const other = otherPerson(paidBy)
  const owed = split === 'equal' ? Math.floor(pence / 2) : split === 'full' ? pence : share
  return { [paidBy]: pence - owed, [other]: owed } as Record<Person, number>
}

/** What one entry adds to the amount `person` is owed. */
function effect(entry: MoneyEntry, person: Person): number {
  if (entry.kind === 'payment') return entry.from === person ? entry.pence : -entry.pence
  return entry.paidBy === person ? entry.shares[otherPerson(person)] : -entry.shares[person]
}

/** What `person` is owed in each currency that isn't settled, in the order the currencies are offered. */
export function balances(entries: MoneyEntry[], person: Person): [Currency, number][] {
  return CURRENCY_CODES.map((code): [Currency, number] => [
    code,
    entries.filter((entry) => entry.currency === code).reduce((sum, entry) => sum + effect(entry, person), 0),
  ]).filter(([, pence]) => pence !== 0)
}

/** `1250.00`, or `48000` in yen: an amount as it is typed. */
export const plain = (pence: number, currency: Currency) => {
  const { digits } = CURRENCIES[currency]
  if (digits === 0) return String(pence)
  return `${Math.floor(pence / 100)}.${two(pence % 100)}`
}

/** `£1,250.00` or `¥48,000`: an amount as it is shown, never with a minus. */
export function shown(pence: number, currency: Currency): string {
  const { symbol } = CURRENCIES[currency]
  const [whole = '', rest] = plain(Math.abs(pence), currency).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',')
  return `${symbol}${grouped}${rest === undefined ? '' : `.${rest}`}`
}

/** "Jay owes you £19.20", as the person holding the phone reads it. */
export function owes(pence: number, me: Person, currency: Currency): string {
  const other = ownerName[otherPerson(me)]
  if (pence === 0) return 'Nothing owed'
  return pence > 0 ? `${other} owes you ${shown(pence, currency)}` : `You owe ${other} ${shown(pence, currency)}`
}

/** The words in the Balance card for one group's entries: a line and then a figure for each currency. */
export function balanceWords(entries: MoneyEntry[], me: Person, usual: Currency): string[] {
  const other = ownerName[otherPerson(me)]
  const owed = balances(entries, me)
  if (owed.length === 0) return ['You are all settled up', shown(0, usual)]
  return owed.flatMap(([code, pence]) => [pence > 0 ? `${other} owes you` : `You owe ${other}`, shown(pence, code)])
}

/** The group Money shows: the one last asked for if it still exists, and Home (which has no id) otherwise. */
export const groupShown = (model: Model): Group | undefined =>
  model.saved.groups.find((group) => group.id === model.group?.id)

/** The entries of the group Money shows. */
export const moneyShown = (model: Model): MoneyEntry[] => {
  const id = groupShown(model)?.id
  return model.saved.money.filter((entry) => entry.group === id)
}

/** The name a payment's row goes by. */
export const paymentName = (payment: Payment) =>
  `${ownerName[payment.from]} paid ${ownerName[otherPerson(payment.from)]}`

/** Newest first, as Money lists them. */
export const newestFirst = (entries: MoneyEntry[]) =>
  entries.toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)

/** The entries Money lists for a search and an "Added by" choice. Only expenses have a name to search. */
export function matching(entries: MoneyEntry[], search: string, addedBy: Person | 'anyone'): MoneyEntry[] {
  const wanted = search.trim().toLowerCase()
  return entries.filter(
    (entry) =>
      (addedBy === 'anyone' || entry.addedBy === addedBy) &&
      (wanted === '' || (entry.kind === 'expense' && entry.title.toLowerCase().includes(wanted))),
  )
}

/* To-dos. */

export const listName = (list: TodoList) => (list === 'shopping' ? 'Groceries' : ownerName[list])
/** The order the lists are in on the To-dos tab. */
export const LISTS: TodoList[] = ['shopping', ...PEOPLE]
export const isOpen = (todo: Todo) => todo.doneAt === undefined
/** What a tab's link is called. To-dos says how many of this person's own open to-dos are past their day. */
export function tabName(model: Model, tab: Tab): string {
  const late = model.saved.todos
    .map((todo) => asShown(model.saved, todo))
    .filter((todo) => todo.list === model.me && isOpen(todo) && todo.due !== undefined && todo.due < TODAY).length
  return tab === 'To-dos' && late > 0 ? `To-dos, ${late} late` : tab
}
/** What is open on a list, in the order the phone shows it: the newest at the bottom. */
export const openOn = (todos: Todo[], list: TodoList) =>
  todos
    .filter((todo) => todo.list === list && isOpen(todo))
    .toSorted((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
/** Open to-dos that are due today or late, which Home lists. */
export const dueNow = (todos: Todo[]) =>
  todos.filter((todo) => isOpen(todo) && todo.due !== undefined && todo.due <= TODAY)
