import { expect, type Locator, type Page } from '@playwright/test'
import * as fc from 'fast-check'
import { dragTo, pickDate, pickTime, swipeDown, swipeLeft, tapBehind, write } from '../../flows/flow.ts'
import {
  CURRENCIES,
  CURRENCY_CODES,
  NEW_ID,
  NEW_TIME,
  OWNERS,
  PEOPLE,
  TODAY,
  addDays,
  asShown,
  balances,
  change,
  clock,
  dayWords,
  deletePlan as forgetPlan,
  dueNow,
  eventOf,
  groupShown,
  isOpen,
  listName,
  moneyShown,
  newestFirst,
  openOn,
  otherPerson,
  owes,
  ownerName,
  paymentName,
  plain,
  sharesFor,
  shown,
  tabName,
  undo,
  weeksBetween,
  type Category,
  type Currency,
  type Expense,
  type Model,
  type MoneyEntry,
  type Owner,
  type Plan,
  type Split,
  type Tab,
  type Todo,
  type TodoList,
} from './model.ts'
import { glance, screenShows } from './rules.ts'

/**
 * Everything the random-tap test can do on the phone. Each action is drawn by fast-check as plain values, then
 * performed the way a person would: by role and name, never by class name. An action that isn't possible as things
 * stand, such as deleting from an empty list, is passed over, not failed.
 */

/* Made-up values. Nothing here is a real name, place or amount. */

/** Names that are awkward to draw or to save: no gaps to break at, long, emoji, spaces round them, quotes, markup. */
const AWKWARD = [
  'Pretendabsolutelyenormouslylongmadeupwordwithnowheretobreakatallanywhereinsideitwhatsoevernotevenonce',
  'A made-up name that goes on for far longer than anyone would type on a phone, to see where it ends up',
  '🧪 Pretend 🦄 emoji 👩‍🔬 thing',
  '   Padded pretend thing   ',
  '"Quoted" ‘pretend’ “thing”',
  '<b>Not bold</b> & pretend',
  '0',
  'Crème brûlée façade, pretend',
]
const TODOS = [
  'Pretend shelf',
  'Made-up parcel',
  'Imaginary oat milk',
  'Fake eggs',
  'Sham recycling',
  'Mock rice',
  ...AWKWARD,
]
const PLANS = [
  'Pretend ramen',
  'Made-up dentist',
  'Imaginary yoga',
  'Fake lunch',
  'Sham call',
  'Mock recycling',
  ...AWKWARD,
]
const EXPENSES = [
  'Pretend groceries',
  'Made-up dinner',
  'Imaginary trainers',
  'Fake taxi',
  'Sham cinema',
  'Mock bill',
  ...AWKWARD,
]
/** A group's name can be 40 characters at most. */
const GROUPS = [
  'Pretend trip',
  'Made-up weekend',
  '🧳 Imaginary holiday',
  '  Padded pretend group  ',
  '"Quoted" ‘group’',
  '0',
]

/** Which of the things on screen an action is for, counted round: the fifth of three is the second. */
const which = fc.nat({ max: 999 })
const owner = fc.constantFrom(...OWNERS)
const list = fc.constantFrom<TodoList>('shopping', ...PEOPLE)
const currency = fc.constantFrom(...CURRENCY_CODES)
const category = fc.constantFrom<Category>('Groceries', 'Dining out', 'Entertainment', 'Bills', 'Cleaning', 'Etc')
const split = fc.constantFrom<Split>('equal', 'full', 'amounts')
const maybe = <T>(value: fc.Arbitrary<T>) => fc.option(value, { nil: undefined })

/** Days from today: mostly this week or next, sometimes more than a year away. */
const days = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: -7, max: 14 }) },
  { weight: 1, arbitrary: fc.integer({ min: -400, max: 400 }) },
)
/** Days from today for a plan. The Calendar moves a week at a time, so these stay within a couple of months. */
const planDays = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: -3, max: 6 }) },
  { weight: 1, arbitrary: fc.integer({ min: -45, max: 45 }) },
)
/** A start and a later end on the picker's five-minute steps, the end before midnight. */
const times = fc
  .tuple(fc.integer({ min: 0, max: 286 }), fc.integer({ min: 1, max: 60 }))
  .map(([start, length]) => ({ start: start * 5, end: Math.min(start + length, 287) * 5 }))
/** From a penny to the most that can be typed: seven figures before the point. */
const pence = fc.oneof(
  { weight: 2, arbitrary: fc.integer({ min: 1, max: 200 }) },
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 50_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 1, max: 999_999_999 }) },
)
/** How an amount is typed: in full, as short as it goes, with its symbol and commas, or with a comma for the point. */
const typing = fc.constantFrom('full', 'short', 'symbol', 'comma')
type Typing = 'full' | 'short' | 'symbol' | 'comma'

const expenseFields = {
  title: fc.constantFrom(...EXPENSES),
  pence,
  typing,
  /** Missing leaves the currency as it is. */
  currency: maybe(currency),
  category: maybe(category),
  paidByMe: fc.boolean(),
  split,
  /** With amounts: how much of the cost the one who didn't pay owes, as a hundredth. */
  part: fc.integer({ min: 0, max: 100 }),
  days,
}

const ACTIONS = {
  /* To-dos */
  addTodo: fc.record({
    title: fc.constantFrom(...TODOS),
    list,
    due: maybe(days),
    /** With Add beside the list's name, or the + when it is false. */
    beside: fc.boolean(),
  }),
  /** With "Enter into calendar?" switched on, so a plan is added too. */
  enterTodo: fc.record({
    title: fc.constantFrom(...TODOS),
    list: fc.constantFrom(...PEOPLE),
    /** Missing leaves it for today, which the switch offers. */
    due: maybe(planDays),
    when: fc.oneof(fc.constant('all day' as const), times),
  }),
  editTodo: fc.record({
    which,
    /** An empty name can't be saved, so the to-do keeps the one it had. */
    title: maybe(fc.constantFrom(...TODOS, '   ')),
    list: maybe(list),
    due: fc.oneof(fc.constant('keep' as const), fc.constant('none' as const), days),
    /** Only for one that is in the calendar. */
    when: maybe(fc.oneof(fc.constant('all day' as const), times)),
  }),
  tickTodo: fc.record({ which }),
  tickOnHome: fc.record({ which }),
  untickTodo: fc.record({ which }),
  deleteTodo: fc.record({ which, swipe: fc.boolean() }),
  /** Dragged into the next place by a finger, or taken to any place by the arrow keys. */
  moveTodo: fc.record({ which, to: which, drag: fc.boolean() }),
  /* Calendar */
  addPlan: fc.record({
    title: fc.constantFrom(...PLANS),
    owner,
    days: planDays,
    /** Go to the day first, or stay put and choose the day in the sheet. */
    goThere: fc.boolean(),
    /** Tap this hour on the day, or the + when it is missing. */
    hour: maybe(fc.integer({ min: 6, max: 22 })),
    /** Missing keeps the times the sheet offers. */
    when: maybe(fc.oneof(fc.constant('all day' as const), times)),
  }),
  editPlan: fc.record({
    which,
    title: maybe(fc.constantFrom(...PLANS)),
    owner: maybe(owner),
    days: maybe(planDays),
    when: maybe(fc.oneof(fc.constant('all day' as const), times)),
  }),
  deletePlan: fc.record({ which }),
  /* Money */
  addExpense: fc.record(expenseFields),
  renameExpense: fc.record({ which, title: fc.constantFrom(...EXPENSES) }),
  editExpense: fc.record({ which, ...expenseFields }),
  settleUp: fc.record({
    which,
    paidByMe: fc.boolean(),
    /** When the payer is the one who owes: how much of it they pay, as a hundredth. */
    part: fc.integer({ min: 1, max: 100 }),
    /** When they aren't, or nothing is owed: any amount. */
    pence,
    typing,
  }),
  deleteEntry: fc.record({ which, swipe: fc.boolean() }),
  search: fc.record({ which, for: fc.constantFrom('part of a name', 'something else', 'nothing') }),
  addedBy: fc.record({ who: fc.constantFrom('Anyone', 'You', 'the other') }),
  closeSearch: fc.record({}),
  addGroup: fc.record({ name: fc.constantFrom(...GROUPS), currency }),
  showGroup: fc.record({ which }),
  editGroup: fc.record({ name: maybe(fc.constantFrom(...GROUPS)), currency: maybe(currency) }),
  deleteGroup: fc.record({}),
  /* Everywhere */
  clearFields: fc.record({ on: fc.constantFrom('to-do', 'plan', 'expense', 'group'), which }),
  /** Types a new name, then closes the sheet without its cross. */
  leaveSheet: fc.record({
    on: fc.constantFrom('to-do', 'plan', 'expense', 'group'),
    which,
    name: fc.constantFrom(...GROUPS),
    how: fc.constantFrom('swipe', 'tap'),
  }),
  undo: fc.record({}),
  switchTab: fc.record({ tab: fc.constantFrom<Tab>('Home', 'Calendar', 'To-dos', 'Money', 'More') }),
  back: fc.record({}),
  reload: fc.record({}),
  switchPerson: fc.record({}),
  wallTime: fc.record({
    how: fc.constantFrom('add', 'remove', 'reset', 'from', 'until'),
    which,
    time: fc.nat({ max: 287 }),
  }),
  wake: fc.record({ minutes: fc.constantFrom(5, 10, 30) }),
}

type Name = keyof typeof ACTIONS
type Made<N extends Name> = (typeof ACTIONS)[N] extends fc.Arbitrary<infer Values> ? Values : never
export type Action = { [N in Name]: { do: N } & Made<N> }[Name]

/** How often each action is drawn, against the others. Adding comes up most, so there is something to act on. */
const WEIGHTS: Record<Name, number> = {
  addTodo: 6,
  enterTodo: 4,
  editTodo: 4,
  tickTodo: 4,
  tickOnHome: 2,
  untickTodo: 3,
  deleteTodo: 3,
  moveTodo: 4,
  addPlan: 5,
  editPlan: 4,
  deletePlan: 2,
  addExpense: 7,
  renameExpense: 2,
  editExpense: 4,
  settleUp: 4,
  deleteEntry: 3,
  search: 2,
  addedBy: 2,
  closeSearch: 1,
  addGroup: 2,
  showGroup: 2,
  editGroup: 1,
  deleteGroup: 1,
  clearFields: 3,
  leaveSheet: 3,
  undo: 8,
  switchTab: 3,
  back: 2,
  reload: 3,
  switchPerson: 2,
  wallTime: 3,
  wake: 1,
}

const names = Object.keys(ACTIONS) as Name[]
export const action: fc.Arbitrary<Action> = fc.oneof(
  ...names.map((name) => ({
    weight: WEIGHTS[name],
    arbitrary: (ACTIONS[name] as fc.Arbitrary<object>).map((made) => ({ do: name, ...made }) as Action),
  })),
)

/* Performing them. */

export interface Phone {
  page: Page
  model: Model
}

/** An action as it will be done: what to tell a person, and the doing. `run` answers 'skipped' if it found it couldn't. */
interface Step {
  words: string
  run: () => Promise<void | 'skipped'>
}

const LONGEST_QUOTE = 44
/** A name in a sentence, cut short when it is one of the long ones. */
const quote = (text: string) => `“${text.length > LONGEST_QUOTE ? `${text.slice(0, LONGEST_QUOTE)}…` : text}”`
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const at = <T>(items: T[], index: number): T | undefined => items[index % items.length]

/** The name as it is typed, and as it should be saved: without the spaces round it, and not one already taken. */
function named(wanted: string, taken: string[]): { typed: string; saved: string } {
  const plainName = wanted.trim()
  if (!taken.includes(plainName)) return { typed: wanted, saved: plainName }
  let count = 2
  while (taken.includes(`${plainName} (${count})`)) count += 1
  return { typed: `${plainName} (${count})`, saved: `${plainName} (${count})` }
}

/**
 * The names Undo would give back, while its message may still be on screen. They count as taken: a deleted to-do's
 * name is free again, but a second one given it would have a twin once Undo brought the first back, and the rows
 * are told apart by name.
 */
const undoNames = (model: Model): string[] =>
  (model.undo ?? []).flatMap(({ before }) => {
    if (!before) return []
    const name = 'title' in before ? before.title : 'name' in before ? before.name : undefined
    return typeof name === 'string' ? [name] : []
  })

/** An amount as someone might type it. Every way of typing it stands for the same sum. */
function typed(amount: number, code: Currency, how: Typing): string {
  const full = plain(amount, code)
  if (how === 'symbol') return shown(amount, code)
  if (CURRENCIES[code].digits === 0) return full
  if (how === 'short') return full.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
  return how === 'comma' ? full.replace('.', ',') : full
}

const main = (page: Page) => page.getByRole('main')
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })

/** Shows a tab, by tapping it in the bar at the bottom, unless it is the one on screen. */
async function open({ page, model }: Phone, tab: Tab) {
  if (model.tab === tab) return
  const link = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: tabName(model, tab), exact: true })
  await link.click()
  /* The old screen stays for a moment after the tap. Without this wait, a to-do and an expense with the same name
     are mixed up: the row found is the one on the screen that is about to go. */
  await expect(link).toHaveAttribute('aria-current', 'page')
  model.tab = tab
  model.history.push(tab)
  model.day = TODAY
}

/** Picks from a dropdown: opens it, then taps the choice. */
async function choose(field: Locator, option: string) {
  await field.click()
  await field.page().getByRole('option', { name: option, exact: true }).click()
}

/* To-dos */

/** The row of a to-do on the To-dos tab, or of an expense on Money: the one whose delete button names it. */
const rowOf = (page: Page, name: string) =>
  main(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: `Delete ${name}`, exact: true }) })

/**
 * The names to-dos and plans have between them. A to-do that is in the calendar takes its plan's, so one of each
 * can't be given the same name without two rows of a screen ending up with it.
 */
const titles = ({ saved, ...model }: Model) => [
  ...saved.todos.flatMap((todo) => [todo.title, asShown(saved, todo).title]),
  ...saved.plans.map((plan) => plan.title),
  ...undoNames({ saved, ...model }),
]
/** Every to-do as the screens show it. */
const todosShown = ({ saved }: Model) => saved.todos.map((todo) => asShown(saved, todo))
/** A to-do as it is saved, to change it in the model. */
const stored = ({ saved }: Model, { id }: Todo) => saved.todos.find((todo) => todo.id === id)

function addTodo(phone: Phone, made: Made<'addTodo'>): Step {
  const { page, model } = phone
  const { typed: text, saved: title } = named(made.title, titles(model))
  const shopping = made.list === 'shopping'
  const due = made.due === undefined || shopping ? undefined : addDays(TODAY, made.due)
  return {
    words: `On To-dos, add ${quote(title)} to ${listName(made.list)}${due ? `, due ${due}` : ''}, with ${made.beside ? 'Add beside its name' : 'the +'}`,
    run: async () => {
      await open(phone, 'To-dos')
      const form = sheet(page, 'Add')
      const choice = form
        .getByRole('group', { name: 'List' })
        .getByRole('button', { name: listName(made.list), exact: true })
      const field = form.getByLabel(shopping ? 'Item' : 'To-do', { exact: true })
      if (made.beside) {
        await page.getByRole('button', { name: `Add to ${listName(made.list)}`, exact: true }).click()
        await expect(choice, 'the list is already chosen').toHaveAttribute('aria-pressed', 'true')
        await expect(field, 'its field is ready for typing').toBeFocused()
      } else {
        await page.getByRole('button', { name: 'Add to a list' }).click()
        await choice.click()
      }
      await write(field, text)
      if (due) await pickDate(form.getByRole('button', { name: /^Due, / }), due)
      await glance(page)
      await form.getByRole('button', { name: shopping ? 'Add item' : 'Add to-do' }).click()
      /* The sheet stays open for the next item on the Groceries list. */
      if (shopping) await form.getByRole('button', { name: 'Close' }).click()
      change(
        model,
        'todos',
        undefined,
        { id: NEW_ID, list: made.list, title, ...(due && { due }), createdAt: NEW_TIME },
        false,
      )
    },
  }
}

function enterTodo(phone: Phone, made: Made<'enterTodo'>): Step {
  const { page, model } = phone
  const { typed: text, saved: title } = named(made.title, titles(model))
  const date = made.due === undefined ? TODAY : addDays(TODAY, made.due)
  return {
    words: `On To-dos, add ${quote(title)} to ${listName(made.list)} and enter it into the calendar on ${date}, ${whenWords(made.when)}`,
    run: async () => {
      await open(phone, 'To-dos')
      await page.getByRole('button', { name: 'Add to a list' }).click()
      const form = sheet(page, 'Add')
      await form
        .getByRole('group', { name: 'List' })
        .getByRole('button', { name: listName(made.list), exact: true })
        .click()
      await write(form.getByLabel('To-do', { exact: true }), text)
      await form.getByRole('switch', { name: 'Enter into calendar?' }).click()
      if (made.due !== undefined) await pickDate(form.getByRole('button', { name: /^Due, / }), date)
      await setWhen(page, true, made.when)
      await glance(page)
      await form.getByRole('button', { name: 'Add to-do' }).click()
      const span = made.when === 'all day' ? {} : made.when
      const todo = { id: NEW_ID, list: made.list, title, due: date, createdAt: NEW_TIME }
      change(model, 'todos', undefined, todo, false)
      change(model, 'plans', undefined, { id: NEW_ID, owner: made.list, title, date, ...span }, false)
    },
  }
}

function editTodo(phone: Phone, made: Made<'editTodo'>): Step | null {
  const { page, model } = phone
  const todo = at(todosShown(model), made.which)
  if (!todo) return null
  const event = eventOf(model.saved, todo)
  const others = titles(model).filter((title) => title !== todo.title)
  const renamed = made.title === undefined || made.title.trim() === '' ? undefined : named(made.title, others)
  const title = renamed?.saved ?? todo.title
  const onList = made.list ?? todo.list
  /* One that is in the calendar isn't offered "No date". */
  const newDay = event && made.due === 'none' ? 'keep' : made.due
  const due = newDay === 'keep' ? todo.due : newDay === 'none' ? undefined : addDays(TODAY, newDay)
  const when = event && onList !== 'shopping' ? made.when : undefined
  const kept = onList === 'shopping' ? undefined : due
  const { due: _old, ...rest } = todo
  const changes = [
    made.title !== undefined && (renamed ? `call it ${quote(title)}` : 'clear its name'),
    made.list !== undefined && `put it on ${listName(onList)}`,
    onList !== 'shopping' && newDay !== 'keep' && (due ? `make it due ${due}` : 'take its date off'),
    when && `set it ${whenWords(when)}`,
  ].filter(Boolean)
  return {
    words: `On To-dos, open ${quote(todo.title)}, ${changes.length > 0 ? changes.join(', ') : 'change nothing'} and save`,
    run: async () => {
      await open(phone, 'To-dos')
      await rowOf(page, todo.title).getByRole('button').nth(1).click()
      const form = sheet(page, 'Details')
      if (made.list !== undefined)
        await form
          .getByRole('group', { name: 'List' })
          .getByRole('button', { name: listName(onList), exact: true })
          .click()
      if (made.title !== undefined) await write(form.getByRole('textbox'), renamed?.typed ?? made.title)
      if (onList !== 'shopping' && newDay !== 'keep') {
        const field = form.getByRole('button', { name: /^Due, / })
        if (due) await pickDate(field, due)
        else {
          await field.click()
          await sheet(page, 'Due').getByRole('button', { name: 'No date' }).click()
        }
      }
      if (event && when) await setWhen(page, event.start === undefined, when)
      await glance(page)
      await form.getByRole('button', { name: 'Save', exact: true }).click()
      const before = stored(model, todo)
      /* On the Groceries list it is a new item that has left its event behind, which can be taken back. */
      if (event && onList === 'shopping')
        return change(model, 'todos', before, { ...rest, id: NEW_ID, list: onList, title }, true)
      change(model, 'todos', before, { ...rest, list: onList, title, ...(kept && { due: kept }) }, false)
      if (!event || onList === 'shopping' || !kept) return
      const { start, end, ...same } = event
      const span = when === 'all day' ? {} : (when ?? (start === undefined ? {} : { start, end }))
      /* It moves to the other person with the to-do, unless it is for both. */
      const whose = event.owner === 'both' || onList === todo.list ? event.owner : onList
      change(model, 'plans', event, { ...same, owner: whose, title, date: kept, ...span }, false)
    },
  }
}

function tickTodo(phone: Phone, made: Made<'tickTodo'>, onHome = false): Step | null {
  const { page, model } = phone
  const todo = at(onHome ? dueNow(todosShown(model)) : todosShown(model).filter(isOpen), made.which)
  if (!todo) return null
  return {
    words: `On ${onHome ? 'Home' : 'To-dos'}, tick off ${quote(todo.title)}`,
    run: async () => {
      await open(phone, onHome ? 'Home' : 'To-dos')
      await main(page)
        .getByRole('button', { name: `Tick off ${todo.title}`, exact: true })
        .click()
      change(model, 'todos', stored(model, todo), { ...todo, doneAt: NEW_TIME }, true)
    },
  }
}

function untickTodo(phone: Phone, made: Made<'untickTodo'>): Step | null {
  const { page, model } = phone
  const todo = at(
    todosShown(model).filter((one) => !isOpen(one)),
    made.which,
  )
  if (!todo) return null
  const { doneAt: _done, ...open_ } = todo
  return {
    words: `On To-dos, untick ${quote(todo.title)}`,
    run: async () => {
      await open(phone, 'To-dos')
      await main(page)
        .getByRole('button', { name: `Untick ${todo.title}`, exact: true })
        .click()
      /* No message, so the one before it, and its Undo, stay. */
      change(model, 'todos', stored(model, todo), open_, false)
    },
  }
}

function deleteTodo(phone: Phone, made: Made<'deleteTodo'>): Step | null {
  const { page, model } = phone
  const todo = at(todosShown(model), made.which)
  if (!todo) return null
  return {
    words: `On To-dos, ${made.swipe ? 'swipe' : 'open'} ${quote(todo.title)} ${made.swipe ? 'left and tap its bin' : 'and tap Delete'}`,
    run: async () => {
      await open(phone, 'To-dos')
      const row = rowOf(page, todo.title)
      if (made.swipe) {
        await swipeLeft(row)
        await row.getByRole('button', { name: `Delete ${todo.title}`, exact: true }).click()
      } else {
        await row.getByRole('button').nth(1).click()
        await sheet(page, 'Details').getByRole('button', { name: 'Delete', exact: true }).click()
      }
      change(model, 'todos', stored(model, todo), undefined, true)
    },
  }
}

function moveTodo(phone: Phone, made: Made<'moveTodo'>): Step | null {
  const { page, model } = phone
  const todos = todosShown(model)
  const todo = at(
    todos.filter((one) => isOpen(one) && openOn(todos, one.list).length > 1),
    made.which,
  )
  if (!todo) return null
  const before = openOn(todos, todo.list)
  const from = before.indexOf(todo)
  /* A finger can only reach what is on the screen, and the next one along always is. */
  const nextTo = from === 0 || (made.to % 2 === 0 && from < before.length - 1) ? from + 1 : from - 1
  const to = made.drag ? nextTo : made.to % before.length
  const other = before[to]
  if (!other || other === todo) return null
  return {
    words: `On To-dos, ${made.drag ? 'drag' : 'use the arrow keys to move'} ${quote(todo.title)} to place ${to + 1} on ${listName(todo.list)}`,
    run: async () => {
      await open(phone, 'To-dos')
      const row = rowOf(page, todo.title)
      if (made.drag) {
        /* Clear of the tab bar and the message above it. */
        await row.evaluate((element) => element.scrollIntoView({ block: 'center' }))
        await dragTo(row, rowOf(page, other.title))
      } else {
        const grip = row.getByRole('button', { name: /^Move / })
        for (let place = from; place !== to; place += Math.sign(to - from))
          await grip.press(to > from ? 'ArrowDown' : 'ArrowUp')
      }
      model.moved = before
        .filter((one) => one !== todo)
        .toSpliced(to, 0, todo)
        .map((one) => one.id)
    },
  }
}

/* Calendar */

/** Shows a day on the Calendar: a week at a time to its week, then a tap on the day. */
async function showDay(phone: Phone, day: string) {
  const { page, model } = phone
  await open(phone, 'Calendar')
  const weeks = weeksBetween(model.day, day)
  const arrow = page.getByRole('button', { name: weeks > 0 ? 'Next week' : 'Previous week' })
  for (let tapped = 0; tapped < Math.abs(weeks); tapped += 1) await arrow.click()
  await main(page)
    .getByRole('button', { name: dayWords(day), exact: true })
    .click()
  model.day = day
}

/** Sets the plan sheet's times, or turns All day on. `allDay` is how the sheet stands. */
async function setWhen(page: Page, allDay: boolean, when: 'all day' | { start: number; end: number }) {
  const toggle = page.getByRole('switch', { name: 'All day' })
  if (when === 'all day') {
    if (!allDay) await toggle.click()
    return
  }
  if (allDay) await toggle.click()
  const field = page.getByRole('button', { name: /^Time, / })
  await pickTime(field, clock(when.start), 'Starts')
  await pickTime(field, clock(when.end), 'Ends')
}

const whenWords = (when: 'all day' | { start: number; end: number }) =>
  when === 'all day' ? 'all day' : `from ${clock(when.start)} to ${clock(when.end)}`

function addPlan(phone: Phone, made: Made<'addPlan'>): Step {
  const { page, model } = phone
  const { typed: text, saved: title } = named(made.title, titles(model))
  const date = addDays(TODAY, made.days)
  return {
    words:
      `On Calendar, ${made.goThere ? `go to ${date} and add` : `add for ${date}`} ${quote(title)} for ${ownerName[made.owner]}, ` +
      `${made.hour === undefined ? 'with the +' : `by tapping ${clock(made.hour * 60)}`}, ` +
      `${made.when ? whenWords(made.when) : 'at the time offered'}`,
    run: async () => {
      if (made.goThere) await showDay(phone, date)
      else await open(phone, 'Calendar')
      /* What the sheet offers: the hour tapped, the next hour today, or nine on another day. */
      const start = made.hour !== undefined ? made.hour * 60 : model.day === TODAY ? 11 * 60 : 9 * 60
      /* The far left of the hour, which no plan covers. */
      if (made.hour !== undefined)
        await page.getByRole('button', { name: `Add a plan at ${clock(start)}` }).click({ position: { x: 16, y: 12 } })
      else await page.getByRole('button', { name: 'Add a plan', exact: true }).click()
      const form = sheet(page, 'New plan')
      await write(form.getByLabel('Plan', { exact: true }), text)
      await form
        .getByRole('group', { name: 'Who' })
        .getByRole('button', { name: ownerName[made.owner], exact: true })
        .click()
      if (!made.goThere) await pickDate(form.getByRole('button', { name: /^Date, / }), date)
      if (made.when) await setWhen(page, false, made.when)
      await glance(page)
      await form.getByRole('button', { name: 'Save plan' }).click()
      const span = made.when === 'all day' ? {} : (made.when ?? { start, end: start + 60 })
      change(model, 'plans', undefined, { id: NEW_ID, owner: made.owner, title, date, ...span }, true)
    },
  }
}

/**
 * Opens a plan from its day. Answers false when it isn't drawn because too many plans clash at that time:
 * the day then shows a count such as "+2" in their place.
 */
async function openPlan(phone: Phone, plan: Plan): Promise<boolean> {
  const { page } = phone
  await showDay(phone, plan.date)
  const drawn =
    plan.start === undefined
      ? main(page).getByRole('button', { name: `${plan.title} All day`, exact: true })
      : main(page).getByRole('button', {
          name: new RegExp(`^${escaped(plan.title)}\\s*\\d\\d:\\d\\d to \\d\\d:\\d\\d`),
        })
  const counted = main(page).getByRole('button', { name: /^\+\d+$/ })
  await expect(drawn.or(counted).first()).toBeVisible()
  if (!(await drawn.isVisible())) return false
  await drawn.click()
  return true
}

function editPlan(phone: Phone, made: Made<'editPlan'>): Step | null {
  const { page, model } = phone
  const plan = at(model.saved.plans, made.which)
  if (!plan) return null
  const others = titles(model).filter((title) => title !== plan.title)
  const renamed = made.title === undefined ? undefined : named(made.title, others)
  const date = made.days === undefined ? plan.date : addDays(TODAY, made.days)
  const { start: _start, end: _end, ...rest } = plan
  const span =
    made.when === 'all day' ? {} : (made.when ?? (plan.start === undefined ? {} : { start: plan.start, end: plan.end }))
  const changes = [
    renamed && `call it ${quote(renamed.saved)}`,
    made.owner !== undefined && `make it ${ownerName[made.owner]}’s`,
    made.days !== undefined && `move it to ${date}`,
    made.when && `set it ${whenWords(made.when)}`,
  ].filter(Boolean)
  return {
    words: `On Calendar, open ${quote(plan.title)} on ${plan.date}, ${changes.length > 0 ? changes.join(', ') : 'change nothing'} and save`,
    run: async () => {
      if (!(await openPlan(phone, plan))) return 'skipped'
      const form = sheet(page, 'Edit plan')
      if (renamed) await write(form.getByLabel('Plan', { exact: true }), renamed.typed)
      if (made.owner !== undefined)
        await form
          .getByRole('group', { name: 'Who' })
          .getByRole('button', { name: ownerName[made.owner], exact: true })
          .click()
      if (made.days !== undefined) await pickDate(form.getByRole('button', { name: /^Date, / }), date)
      if (made.when) await setWhen(page, plan.start === undefined, made.when)
      await glance(page)
      await form.getByRole('button', { name: 'Save plan' }).click()
      const owner_: Owner = made.owner ?? plan.owner
      change(model, 'plans', plan, { ...rest, title: renamed?.saved ?? plan.title, owner: owner_, date, ...span }, true)
    },
  }
}

function deletePlan(phone: Phone, made: Made<'deletePlan'>): Step | null {
  const { page, model } = phone
  const plan = at(model.saved.plans, made.which)
  if (!plan) return null
  return {
    words: `On Calendar, open ${quote(plan.title)} on ${plan.date} and tap Delete`,
    run: async () => {
      if (!(await openPlan(phone, plan))) return 'skipped'
      await sheet(page, 'Edit plan').getByRole('button', { name: 'Delete', exact: true }).click()
      forgetPlan(model, plan)
    },
  }
}

/* Money */

const isExpense = (entry: MoneyEntry): entry is Expense => entry.kind === 'expense'
const expenseTitles = (model: Model) => [
  ...model.saved.money.filter(isExpense).map((expense) => expense.title),
  ...undoNames(model),
]
const groupWords = (model: Model) => (groupShown(model) ? ` (in ${quote(groupShown(model)?.name ?? '')})` : '')

/** Taps one of the things behind the three dots on Money. */
async function chooseAction(page: Page, name: 'Search and filter' | 'Settle up') {
  await main(page).getByRole('button', { name: 'More actions' }).click()
  await sheet(page, 'More actions').getByRole('button', { name }).click()
}

/** The card on Money that searches and filters, which may be closed. */
async function findCard(phone: Phone) {
  await open(phone, 'Money')
  await main(phone.page).getByRole('button', { name: 'More actions' }).waitFor()
  return main(phone.page).getByRole('region', { name: 'Find an expense' })
}

/** The same card, opened if it was closed. */
async function openFindCard(phone: Phone) {
  const card = await findCard(phone)
  if (!(await card.isVisible())) await chooseAction(phone.page, 'Search and filter')
  return card
}

const closeFindCard = (card: Locator) => card.getByRole('button', { name: 'Close search and filter' }).click()

/** Shows every entry of the group on Money: closes the search card, which clears it, and asks for the older months. */
async function showAll(phone: Phone) {
  const { page } = phone
  const card = await findCard(phone)
  if (await card.isVisible()) await closeFindCard(card)
  const older = main(page).getByRole('button', { name: 'Show older' })
  while (await older.isVisible()) await older.click()
}

/** The row of an entry on Money. Payments between the same two people share a name, so they are told apart by their order. */
function entryRow(phone: Phone, entry: MoneyEntry): Locator {
  if (entry.kind === 'expense') return rowOf(phone.page, entry.title)
  const alike = newestFirst(moneyShown(phone.model)).filter(
    (other) => other.kind === 'payment' && other.from === entry.from,
  )
  return rowOf(phone.page, paymentName(entry)).nth(alike.indexOf(entry))
}

/** Fills in the expense sheet, and answers what should be saved from it. */
async function fillExpense(
  phone: Phone,
  form: Locator,
  made: Made<'addExpense'>,
  title: { typed: string },
  was?: Expense,
) {
  const { page, model } = phone
  const code = made.currency ?? was?.currency ?? groupShown(model)?.currency ?? 'GBP'
  const paidBy = made.paidByMe ? model.me : otherPerson(model.me)
  const share = Math.round((made.pence * made.part) / 100)
  const date = addDays(TODAY, made.days)
  await write(form.getByLabel('What for', { exact: true }), title.typed)
  if (made.category) await choose(form.getByRole('combobox', { name: 'Category' }), made.category)
  if (made.currency) await choose(form.getByRole('combobox', { name: 'Currency' }), made.currency)
  await write(form.getByLabel(/^Cost in /), typed(made.pence, code, made.typing))
  await form
    .getByRole('group', { name: 'Paid by' })
    .getByRole('button', { name: made.paidByMe ? 'You' : ownerName[paidBy], exact: true })
    .click()
  const label = { equal: 'Equally', full: 'Owed in full', amounts: 'Amounts' }[made.split]
  await form.getByRole('group', { name: 'Split' }).getByRole('button', { name: label }).click()
  if (made.split === 'amounts') await write(form.getByRole('textbox', { name: / share in / }), plain(share, code))
  await pickDate(form.getByRole('button', { name: /^Date, / }), date)
  await glance(page)
  await form.getByRole('button', { name: 'Save', exact: true }).click()
  const chosen = made.category ?? was?.category
  return {
    date,
    pence: made.pence,
    paidBy,
    shares: sharesFor(made.pence, paidBy, made.split, share),
    currency: code,
    ...(chosen && { category: chosen }),
  }
}

const expenseWords = (model: Model, made: Made<'addExpense'>, code: Currency) =>
  `${shown(made.pence, code)} (typed ${quote(typed(made.pence, code, made.typing))}), ` +
  `paid by ${made.paidByMe ? 'you' : ownerName[otherPerson(model.me)]}, ` +
  `${{ equal: 'split equally', full: 'owed in full', amounts: `with ${shown(Math.round((made.pence * made.part) / 100), code)} of it the other one’s share` }[made.split]}, ` +
  `dated ${addDays(TODAY, made.days)}${made.category ? `, category ${made.category}` : ''}`

function addExpense(phone: Phone, made: Made<'addExpense'>): Step {
  const { page, model } = phone
  const title = named(made.title, expenseTitles(model))
  const code = made.currency ?? groupShown(model)?.currency ?? 'GBP'
  return {
    words: `On Money${groupWords(model)}, add the expense ${quote(title.saved)}: ${expenseWords(model, made, code)}`,
    run: async () => {
      await open(phone, 'Money')
      await page.getByRole('button', { name: 'Add expense' }).click()
      const filled = await fillExpense(phone, sheet(page, 'Add expense'), made, title)
      const group = groupShown(model)?.id
      const expense: Expense = {
        kind: 'expense',
        id: NEW_ID,
        createdAt: NEW_TIME,
        title: title.saved,
        addedBy: model.me,
        ...(group !== undefined && { group }),
        ...filled,
      }
      change(model, 'money', undefined, expense, true)
    },
  }
}

function renameExpense(phone: Phone, made: Made<'renameExpense'>): Step | null {
  const { page, model } = phone
  const expense = at(moneyShown(model).filter(isExpense), made.which)
  if (!expense) return null
  const title = named(
    made.title,
    expenseTitles(model).filter((one) => one !== expense.title),
  )
  return {
    words: `On Money${groupWords(model)}, open ${quote(expense.title)}, tap Edit, call it ${quote(title.saved)} and save`,
    run: async () => {
      await showAll(phone)
      await entryRow(phone, expense).getByRole('button').first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
      const form = sheet(page, 'Edit expense')
      await write(form.getByLabel('What for', { exact: true }), title.typed)
      await glance(page)
      await form.getByRole('button', { name: 'Save', exact: true }).click()
      /* Nothing else was touched, so nothing else may change: not the amount, the shares, the date or who added it. */
      change(model, 'money', expense, { ...expense, title: title.saved }, true)
    },
  }
}

function editExpense(phone: Phone, made: Made<'editExpense'>): Step | null {
  const { page, model } = phone
  const expense = at(moneyShown(model).filter(isExpense), made.which)
  if (!expense) return null
  const title = named(
    made.title,
    expenseTitles(model).filter((one) => one !== expense.title),
  )
  const code = made.currency ?? expense.currency
  return {
    words:
      `On Money${groupWords(model)}, open ${quote(expense.title)}, tap Edit and make it ${quote(title.saved)}: ` +
      expenseWords(model, made, code),
    run: async () => {
      await showAll(phone)
      await entryRow(phone, expense).getByRole('button').first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
      const filled = await fillExpense(phone, sheet(page, 'Edit expense'), made, title, expense)
      change(model, 'money', expense, { ...expense, title: title.saved, ...filled }, true)
    },
  }
}

/** The most that can be typed as one amount: seven figures before the point, or nine in a currency without one. */
const MOST_TYPED = 999_999_999

function settleUp(phone: Phone, made: Made<'settleUp'>): Step | null {
  const { page, model } = phone
  const owed = balances(moneyShown(model), model.me)
  const settling = at(owed, made.which)
  /* With nothing owed, a payment is in the group's own currency. */
  const [code, balance] = settling ?? [groupShown(model)?.currency ?? 'GBP', 0]
  const owing = balance === 0 ? null : balance > 0 ? otherPerson(model.me) : model.me
  const from = made.paidByMe ? model.me : otherPerson(model.me)
  const part = Math.min(Math.max(1, Math.round((Math.abs(balance) * made.part) / 100)), MOST_TYPED)
  const paid = from === owing ? part : made.pence
  const asOffered = from === owing && paid === Math.abs(balance)
  const text = from === owing ? plain(paid, code) : typed(paid, code, made.typing)
  return {
    words:
      `On Money${groupWords(model)}, tap the three dots, then Settle up${owed.length > 1 ? `, choose ${quote(owes(balance, model.me, code))}` : ''} ` +
      `and record ${asOffered ? 'the amount offered' : `${shown(paid, code)} (typed ${quote(text)})`}, ` +
      `paid by ${made.paidByMe ? 'you' : ownerName[from]}`,
    run: async () => {
      await open(phone, 'Money')
      await chooseAction(page, 'Settle up')
      const form = sheet(page, 'Record a payment')
      if (settling !== owed[0])
        await choose(form.getByRole('combobox', { name: 'What to settle' }), owes(balance, model.me, code))
      /* It starts as whoever owes, or as you, so the choice is only tapped for the other one. */
      if (from !== (owing ?? model.me))
        await form
          .getByRole('group', { name: 'Paid by' })
          .getByRole('button', { name: made.paidByMe ? 'You' : ownerName[from], exact: true })
          .click()
      if (!asOffered) await write(form.getByLabel(/^Amount in /), text)
      await glance(page)
      await form.getByRole('button', { name: 'Record payment' }).click()
      const group = groupShown(model)?.id
      change(
        model,
        'money',
        undefined,
        {
          kind: 'payment',
          id: NEW_ID,
          createdAt: NEW_TIME,
          date: TODAY,
          from,
          pence: paid,
          addedBy: model.me,
          currency: code,
          ...(group !== undefined && { group }),
        },
        true,
      )
    },
  }
}

const entryName = (entry: MoneyEntry) =>
  entry.kind === 'expense' ? entry.title : `the payment of ${shown(entry.pence, entry.currency)}`

function deleteEntry(phone: Phone, made: Made<'deleteEntry'>): Step | null {
  const { page, model } = phone
  const entry = at(moneyShown(model), made.which)
  if (!entry) return null
  const name = entry.kind === 'expense' ? quote(entry.title) : entryName(entry)
  return {
    words: `On Money${groupWords(model)}, ${made.swipe ? `swipe ${name} left and tap its bin` : `open ${name} and tap Delete`}`,
    run: async () => {
      await showAll(phone)
      const row = entryRow(phone, entry)
      if (made.swipe) {
        await swipeLeft(row)
        await row.getByRole('button', { name: /^Delete / }).click()
      } else {
        await row.getByRole('button').first().click()
        await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
      }
      change(model, 'money', entry, undefined, true)
    },
  }
}

function search(phone: Phone, made: Made<'search'>): Step | null {
  const { model } = phone
  if (moneyShown(model).length === 0) return null
  const expense = at(moneyShown(model).filter(isExpense), made.which)
  const text =
    made.for === 'nothing'
      ? ''
      : made.for === 'part of a name' && expense
        ? ` ${[...expense.title].slice(1, 6).join('').toUpperCase()} `
        : 'zzz'
  return {
    words: `On Money${groupWords(model)}, ${text === '' ? 'clear the search' : `search for ${quote(text)}`}`,
    run: async () => {
      const card = await openFindCard(phone)
      const field = card.getByRole('searchbox', { name: 'Search by name' })
      if (text !== '') return write(field, text)
      /* The cross is only there while something is typed. */
      if ((await field.inputValue()) !== '') await card.getByRole('button', { name: 'Clear Search by name' }).click()
      await expect(field).toHaveValue('')
    },
  }
}

function addedBy(phone: Phone, made: Made<'addedBy'>): Step | null {
  const { model } = phone
  if (moneyShown(model).length === 0) return null
  const label = made.who === 'the other' ? ownerName[otherPerson(model.me)] : made.who
  return {
    words: `On Money${groupWords(model)}, show what was added by ${label}`,
    run: async () => {
      const card = await openFindCard(phone)
      await card.getByRole('group', { name: 'Added by' }).getByRole('button', { name: label, exact: true }).click()
    },
  }
}

function closeSearch(phone: Phone): Step | null {
  const { model } = phone
  if (moneyShown(model).length === 0) return null
  return {
    words: `On Money${groupWords(model)}, close the search`,
    run: async () => {
      const card = await findCard(phone)
      if (!(await card.isVisible())) return 'skipped'
      await closeFindCard(card)
    },
  }
}

const groupNames = (model: Model) => ['Home', ...model.saved.groups.map((group) => group.name), ...undoNames(model)]

/** Opens the list of groups from the button on Money that names the one shown. */
async function openGroups(phone: Phone) {
  await open(phone, 'Money')
  await main(phone.page)
    .getByRole('button', { name: /^Group, / })
    .click()
  return sheet(phone.page, 'Groups')
}

function addGroup(phone: Phone, made: Made<'addGroup'>): Step | null {
  const { page, model } = phone
  /* More than a few and the list of them is all the test would look at. */
  if (model.saved.groups.length >= 3) return null
  const name = named(made.name, groupNames(model))
  return {
    words: `On Money, add the group ${quote(name.saved)}, usually in ${CURRENCIES[made.currency].plural}`,
    run: async () => {
      await (await openGroups(phone)).getByRole('button', { name: 'New group' }).click()
      const form = sheet(page, 'New group')
      await write(form.getByLabel('Name', { exact: true }), name.typed)
      await choose(form.getByRole('combobox', { name: 'Usual currency' }), CURRENCIES[made.currency].name)
      await glance(page)
      await form.getByRole('button', { name: 'Save', exact: true }).click()
      const group = { id: NEW_ID, name: name.saved, currency: made.currency, createdAt: NEW_TIME }
      change(model, 'groups', undefined, group, true)
      model.group = group
    },
  }
}

function showGroup(phone: Phone, made: Made<'showGroup'>): Step | null {
  const { page, model } = phone
  const shownNow = groupShown(model)
  const group = at(
    [undefined, ...model.saved.groups].filter((one) => one !== shownNow),
    made.which,
  )
  if (model.saved.groups.length === 0) return null
  const name = group?.name ?? 'Home'
  const currencyName = CURRENCIES[group?.currency ?? 'GBP'].name
  return {
    words: `On Money, show the group ${quote(name)}`,
    run: async () => {
      const groups = await openGroups(phone)
      await glance(page)
      await groups.getByRole('button', { name: new RegExp(`^${escaped(name)}\\s+${escaped(currencyName)}`) }).click()
      model.group = group
    },
  }
}

function editGroup(phone: Phone, made: Made<'editGroup'>): Step | null {
  const { page, model } = phone
  const group = groupShown(model)
  if (!group) return null
  const name =
    made.name === undefined
      ? undefined
      : named(
          made.name,
          groupNames(model).filter((one) => one !== group.name),
        )
  const changes = [
    name && `call it ${quote(name.saved)}`,
    made.currency && `make it usually in ${CURRENCIES[made.currency].plural}`,
  ].filter(Boolean)
  return {
    words: `On Money, edit the group ${quote(group.name)}: ${changes.length > 0 ? changes.join(', ') : 'change nothing'} and save`,
    run: async () => {
      await (await openGroups(phone)).getByRole('button', { name: 'Edit this group' }).click()
      const form = sheet(page, 'Edit group')
      if (name) await write(form.getByLabel('Name', { exact: true }), name.typed)
      if (made.currency)
        await choose(form.getByRole('combobox', { name: 'Usual currency' }), CURRENCIES[made.currency].name)
      await glance(page)
      await form.getByRole('button', { name: 'Save', exact: true }).click()
      change(
        model,
        'groups',
        group,
        { ...group, name: name?.saved ?? group.name, currency: made.currency ?? group.currency },
        true,
      )
    },
  }
}

function deleteGroup(phone: Phone): Step | null {
  const { page, model } = phone
  const group = groupShown(model)
  /* A group can only be deleted when nothing is in it. */
  if (!group || moneyShown(model).length > 0) return null
  return {
    words: `On Money, edit the group ${quote(group.name)} and tap Delete`,
    run: async () => {
      await (await openGroups(phone)).getByRole('button', { name: 'Edit this group' }).click()
      await sheet(page, 'Edit group').getByRole('button', { name: 'Delete', exact: true }).click()
      change(model, 'groups', group, undefined, true)
      model.group = undefined
    },
  }
}

/* Everywhere */

/** Opens something saved to change it. Answers its sheet, or null when there is nothing to open. */
function openToChange(
  phone: Phone,
  made: Pick<Made<'clearFields'>, 'on' | 'which'>,
): { name: string; open: () => Promise<Locator | null> } | null {
  const { page, model } = phone
  if (made.on === 'to-do') {
    const todo = at(todosShown(model), made.which)
    if (!todo) return null
    return {
      name: todo.title,
      open: async () => {
        await open(phone, 'To-dos')
        await rowOf(page, todo.title).getByRole('button').nth(1).click()
        return sheet(page, 'Details')
      },
    }
  }
  if (made.on === 'plan') {
    const plan = at(model.saved.plans, made.which)
    if (!plan) return null
    return { name: plan.title, open: async () => ((await openPlan(phone, plan)) ? sheet(page, 'Edit plan') : null) }
  }
  if (made.on === 'expense') {
    const expense = at(moneyShown(model).filter(isExpense), made.which)
    if (!expense) return null
    return {
      name: expense.title,
      open: async () => {
        await showAll(phone)
        await entryRow(phone, expense).getByRole('button').first().click()
        await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
        return sheet(page, 'Edit expense')
      },
    }
  }
  const group = groupShown(model)
  if (!group) return null
  return {
    name: group.name,
    open: async () => {
      await (await openGroups(phone)).getByRole('button', { name: 'Edit this group' }).click()
      return sheet(page, 'Edit group')
    },
  }
}

function clearFields(phone: Phone, made: Made<'clearFields'>): Step | null {
  const { page } = phone
  const thing = openToChange(phone, made)
  if (!thing) return null
  return {
    words: `Open the ${made.on} ${quote(thing.name)} to change it, tap the cross in every field and close the sheet`,
    run: async () => {
      const form = await thing.open()
      if (!form) return 'skipped'
      const crosses = form.getByRole('button', { name: /^Clear / })
      await expect(crosses.first()).toBeVisible()
      for (let left = await crosses.count(); left > 0; left -= 1) {
        await crosses.first().click()
        await expect(crosses, 'a cross goes once its field is empty').toHaveCount(left - 1)
      }
      for (const field of await form.getByRole('textbox').all()) await expect(field).toHaveValue('')
      await glance(page)
      /* Nothing was saved, so nothing may change. */
      await form.getByRole('button', { name: 'Close' }).click()
      await expect(form).toBeHidden()
    },
  }
}

function leaveSheet(phone: Phone, made: Made<'leaveSheet'>): Step | null {
  const { page } = phone
  const thing = openToChange(phone, made)
  if (!thing) return null
  return {
    words: `Open the ${made.on} ${quote(thing.name)}, call it ${quote(made.name)} and ${made.how === 'swipe' ? 'swipe the sheet down' : 'tap behind the sheet'}`,
    run: async () => {
      const form = await thing.open()
      if (!form) return 'skipped'
      const field = form.getByRole('textbox').first()
      const before = await field.inputValue()
      await write(field, made.name)
      await glance(page)
      if (made.how === 'swipe') await swipeDown(form.getByRole('heading').first())
      else await tapBehind(page)
      await expect(form, 'the sheet closes').toBeHidden()
      /* Nothing was saved, so nothing may change, and what was typed is forgotten. */
      await thing.open()
      await expect(field, 'what was typed is forgotten').toHaveValue(before)
      await form.getByRole('button', { name: 'Close' }).click()
      await expect(form).toBeHidden()
    },
  }
}

function tapUndo({ page, model }: Phone): Step | null {
  if (!model.undo) return null
  return {
    words: 'Tap Undo on the message',
    run: async () => {
      const button = page.getByRole('button', { name: 'Undo', exact: true })
      /* The message leaves by itself after five seconds. If it has, there is nothing to tap, and nothing to take back. */
      const tapped = await button.click({ timeout: 1_000 }).then(
        () => true,
        () => false,
      )
      if (tapped) return undo(model)
      await expect(button).toBeHidden()
      model.undo = undefined
      return 'skipped'
    },
  }
}

function switchTab(phone: Phone, made: Made<'switchTab'>): Step | null {
  if (phone.model.tab === made.tab) return null
  return { words: `Tap ${made.tab} in the tab bar`, run: () => open(phone, made.tab) }
}

function back({ page, model }: Phone): Step | null {
  /* With nowhere to go back to, Back would leave the app. */
  const before = model.history.at(-2)
  if (!before) return null
  return {
    words: `Press the phone’s Back, to ${before}`,
    run: async () => {
      await page.goBack()
      model.history.pop()
      model.tab = before
      model.day = TODAY
    },
  }
}

const TABS: Tab[] = ['Home', 'Calendar', 'To-dos', 'Money', 'More']

function reload(phone: Phone): Step {
  const { page, model } = phone
  const from = model.tab
  return {
    words: `Reload the page, look at every tab and come back to ${from}`,
    run: async () => {
      await page.reload()
      /* The message goes, and each screen starts afresh: the Calendar on today, and Money on Home unless it was on screen. */
      model.undo = undefined
      model.day = TODAY
      if (from !== 'Money') model.group = undefined
      /* Nothing may be lost. What was saved is compared after every action, and here each screen is too. */
      for (const tab of [...TABS.filter((tab) => tab !== from), from]) {
        await screenShows(page, model)
        await open(phone, tab)
      }
    },
  }
}

function switchPerson(phone: Phone): Step {
  const { page, model } = phone
  const other = otherPerson(model.me)
  return {
    words: `In Settings, say ${ownerName[other]} is using this phone`,
    run: async () => {
      await open(phone, 'More')
      const who = main(page).getByRole('group', { name: 'Who is using this phone' })
      await who.getByRole('button', { name: ownerName[other], exact: true }).click()
      model.me = other
    },
  }
}

/** Midnight at the end of the day, in the picker's steps of five minutes. The picker shows it as 00:00. */
const MIDNIGHT = 288
const MOST_WALL_TIMES = 5

function wallTime(phone: Phone, made: Made<'wallTime'>): Step | null {
  const { page, model } = phone
  const { settings } = model.saved
  const { wallTimes } = settings
  const index = wallTimes.length === 0 ? 0 : made.which % wallTimes.length
  const period = wallTimes[index]
  const save = (changed: typeof wallTimes) => {
    model.saved = { ...model.saved, settings: { ...settings, wallTimes: changed } }
  }
  const card = main(page).getByRole('region', { name: 'Wall screen' })
  if (made.how === 'add') {
    if (wallTimes.length >= MOST_WALL_TIMES) return null
    return {
      words: 'In Settings, tap Add time for the wall',
      run: async () => {
        await open(phone, 'More')
        await card.getByRole('button', { name: 'Add time' }).click()
        save([...wallTimes, { from: 12 * 60, to: 13 * 60 }])
      },
    }
  }
  if (made.how === 'reset')
    return {
      words: 'In Settings, tap Reset for the wall’s times',
      run: async () => {
        await open(phone, 'More')
        await card.getByRole('button', { name: 'Reset', exact: true }).click()
        save([
          { from: 7 * 60 + 30, to: 9 * 60 },
          { from: 17 * 60 + 30, to: 19 * 60 },
        ])
      },
    }
  if (!period) return null
  const place = `the wall’s ${['first', 'second', 'third', 'fourth', 'fifth'][index]} time`
  if (made.how === 'remove')
    return {
      words: `In Settings, remove ${place}`,
      run: async () => {
        await open(phone, 'More')
        await card.getByRole('button', { name: 'Remove this time' }).nth(index).click()
        save(wallTimes.filter((_, i) => i !== index))
      },
    }
  const from = made.how === 'from' ? made.time * 5 : period.from
  const hourLater = (start: number) => Math.min(start + 60, MIDNIGHT * 5)
  /* An Until an hour after From isn't taken as chosen, so it follows a new From. So does one that From reaches. */
  const follows = from !== period.from && (period.to === hourLater(period.from) || period.to <= from)
  /* A time whose end isn't after its start is ignored by the wall, so none is made. */
  const to =
    made.how === 'until'
      ? period.from + 5 * (1 + (made.time % (MIDNIGHT - period.from / 5)))
      : follows
        ? hourLater(from)
        : period.to
  return {
    words: `In Settings, set ${place} ${made.how === 'from' ? `to start at ${clock(from)}` : `to end at ${clock(to)}`}`,
    run: async () => {
      await open(phone, 'More')
      if (made.how === 'from') await pickTime(card.getByRole('button', { name: /^From, / }).nth(index), clock(from))
      else await pickTime(card.getByRole('button', { name: /^Until, / }).nth(index), clock(to))
      save(wallTimes.map((one, i) => (i === index ? { from, to } : one)))
    },
  }
}

function wake(phone: Phone, made: Made<'wake'>): Step {
  const { page, model } = phone
  return {
    words: `In Settings, keep the wall on for ${made.minutes} min when woken`,
    run: async () => {
      await open(phone, 'More')
      const choices = main(page).getByRole('group', { name: 'When someone wakes it, stay on for' })
      await choices.getByRole('button', { name: `${made.minutes} min`, exact: true }).click()
      model.saved = { ...model.saved, settings: { ...model.saved.settings, wakeMinutes: made.minutes } }
    },
  }
}

/** The step for an action as things stand, or null when it can't be done now. */
function stepFor(phone: Phone, made: Action): Step | null {
  switch (made.do) {
    case 'addTodo':
      return addTodo(phone, made)
    case 'enterTodo':
      return enterTodo(phone, made)
    case 'editTodo':
      return editTodo(phone, made)
    case 'tickTodo':
      return tickTodo(phone, made)
    case 'tickOnHome':
      return tickTodo(phone, made, true)
    case 'untickTodo':
      return untickTodo(phone, made)
    case 'deleteTodo':
      return deleteTodo(phone, made)
    case 'moveTodo':
      return moveTodo(phone, made)
    case 'addPlan':
      return addPlan(phone, made)
    case 'editPlan':
      return editPlan(phone, made)
    case 'deletePlan':
      return deletePlan(phone, made)
    case 'addExpense':
      return addExpense(phone, made)
    case 'renameExpense':
      return renameExpense(phone, made)
    case 'editExpense':
      return editExpense(phone, made)
    case 'settleUp':
      return settleUp(phone, made)
    case 'deleteEntry':
      return deleteEntry(phone, made)
    case 'search':
      return search(phone, made)
    case 'addedBy':
      return addedBy(phone, made)
    case 'closeSearch':
      return closeSearch(phone)
    case 'addGroup':
      return addGroup(phone, made)
    case 'showGroup':
      return showGroup(phone, made)
    case 'editGroup':
      return editGroup(phone, made)
    case 'deleteGroup':
      return deleteGroup(phone)
    case 'clearFields':
      return clearFields(phone, made)
    case 'leaveSheet':
      return leaveSheet(phone, made)
    case 'undo':
      return tapUndo(phone)
    case 'switchTab':
      return switchTab(phone, made)
    case 'back':
      return back(phone)
    case 'reload':
      return reload(phone)
    case 'switchPerson':
      return switchPerson(phone)
    case 'wallTime':
      return wallTime(phone, made)
    case 'wake':
      return wake(phone, made)
  }
}

/**
 * Does one action, and adds what it did to `did`. Answers whether anything was done: an action that isn't
 * possible as things stand is passed over.
 */
export async function perform(phone: Phone, made: Action, did: string[]): Promise<boolean> {
  const step = stepFor(phone, made)
  if (!step) return false
  did.push(step.words)
  if ((await step.run()) !== 'skipped') return true
  did.pop()
  return false
}
