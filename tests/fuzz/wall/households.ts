import * as fc from 'fast-check'
import type { Live } from '../../flows/live.ts'
import { OWNERS, PEOPLE, type Owner, type Person } from '../../../src/shared/people.ts'

/**
 * Made-up households for the wall: what two people could have saved, what the outside gives, and what the clock
 * says. Every name, title and amount is plainly invented. Everything here is data the app can hold: `parse.ts`
 * would keep all of it.
 *
 * The generators in `tests/units/madeUp.ts` are not used: they draw any day from 1970 to 2199, and the wall only
 * draws three days, so nearly every plan would be off screen. They are also built on the app's `@/` imports,
 * which these tests keep away from. Only who is who comes from the app (`src/shared/people.ts`).
 *
 * A household is drawn as a sketch, in days from today and moments from now, then given real dates by `settle`.
 */

export type IsoDate = string
export type TodoList = Person | 'shopping'
export const WALL_LISTS: TodoList[] = ['mel', 'jay', 'shopping']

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
  tentative?: true
  google?: 'open' | 'repeat' | 'locked'
}

export interface Group {
  id: string
  name: string
  currency: Currency
  createdAt: number
}

type Currency = 'GBP' | 'EUR' | 'USD' | 'JPY' | 'KRW'
interface Entry {
  id: string
  date: IsoDate
  pence: number
  currency: Currency
  group?: string
  createdAt: number
}
export type Money =
  | (Entry & { kind: 'expense'; title: string; paidBy: Person; shares: Record<Person, number> })
  | (Entry & { kind: 'payment'; from: Person })

export interface Settings {
  wallTimes: { from: number; to: number }[]
  wakeMinutes: number
}

export interface QuoteReply {
  quote: string
  author: string
}

/** What the quote's server function does when the wall asks. */
export type QuoteAnswer =
  | { gives: 'a quote'; reply: QuoteReply }
  /* It answers, but not with a quote and an author. */
  | { gives: 'nothing'; reply: object }
  | { gives: 'a failure' }

export interface Household {
  /** What the wall's clock says when it is opened. */
  now: Date
  /**
   * Where the home is kept. On the device, the wall reads the browser's own storage, Money included, and has
   * no quote. With an account, it asks the pretend server, which is the only one that has a quote to give.
   */
  kept: 'the device' | 'an account'
  /** Shown whatever the time, as the flows open it, or on and off by the home's own wall times. */
  on: 'always' | 'by its times'
  live: Live
  quote: QuoteAnswer
  todos: Todo[]
  plans: Plan[]
  groups: Group[]
  money: Money[]
  settings: Settings
}

/* ------------------------------------------------------------------------------------------------
 * The home's clock, worked out here and not by the app
 * ---------------------------------------------------------------------------------------------- */

const LONDON = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** A moment as the home's clock shows it. */
export function inLondon(at: Date | number) {
  const parts = Object.fromEntries(LONDON.formatToParts(at).map(({ type, value }) => [type, value]))
  const day: IsoDate = `${parts.year}-${parts.month}-${parts.day}`
  return { day, minute: Number(parts.hour) * 60 + Number(parts.minute), second: Number(parts.second) }
}

const atNoon = (day: IsoDate) => new Date(`${day}T12:00:00Z`)

export const addDays = (day: IsoDate, days: number): IsoDate =>
  new Date(atNoon(day).getTime() + days * 86_400_000).toISOString().slice(0, 10)

export const daysBetween = (from: IsoDate, to: IsoDate) =>
  Math.round((atNoon(to).getTime() - atNoon(from).getTime()) / 86_400_000)

const named = (options: Intl.DateTimeFormatOptions) => {
  const words = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
  return (day: IsoDate) => words.format(atNoon(day))
}
/** `Thu`. */
export const shortWeekday = named({ weekday: 'short' })
/** `Thursday 14 January`. */
export const longDay = named({ weekday: 'long', day: 'numeric', month: 'long' })
/** `Thu 14 Jan 2027`. */
const fullDay = named({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** The first moment of a day in the home. The clocks never change at midnight, so it is one of these two. */
export function startOfDay(day: IsoDate): number {
  const gmt = new Date(`${day}T00:00:00Z`).getTime()
  const found = [gmt, gmt - 3_600_000].find((moment) => inLondon(moment).day === day && inLondon(moment).minute === 0)
  if (found === undefined) throw new Error(`${day} has no midnight in London`)
  return found
}

export const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/* ------------------------------------------------------------------------------------------------
 * Words
 * ---------------------------------------------------------------------------------------------- */

type Shape = 'plain' | 'long' | 'emoji' | 'one long word' | 'other alphabets'

const LONG_TAIL =
  ' that goes on and on for the sake of the test, far past the width of any card, then carries on a while longer to be sure of it'
const LONG_WORD = 'Madeupunbrokenwordthatneverendsandhasnospacesanywhereinitatallsothatnothingcanwrapitontoasecondline'
const OTHER_ALPHABETS = [
  '作り話のテスト予定',
  'Выдуманное дело для проверки',
  'Ψεύτικο τεστ για τον τοίχο',
  '벽을 시험하려고 지어낸 아주 긴 일정',
]

/** The names take turns, so a household has several without any being drawn, which would only be more to cut down. */
const inTurn = (names: string[], number: number) => names[number % names.length] ?? ''

/** A title in one of the shapes that strain a card, numbered so that two of them are never the same. */
function titled(names: string[], shape: Shape, number: number): string {
  const name = inTurn(names, number)
  if (shape === 'long') return `${name} ${number}${LONG_TAIL}`
  if (shape === 'emoji') return `🧪🦄 ${name} ${number} 🎈🎉👩‍👩‍👧‍👦`
  if (shape === 'one long word') return `${LONG_WORD}${number}`
  if (shape === 'other alphabets') return `${inTurn(OTHER_ALPHABETS, number)} ${number}`
  return `${name} ${number}`
}

const shape: fc.Arbitrary<Shape> = fc.constantFrom('plain', 'long', 'emoji', 'one long word', 'other alphabets')

const TODO_NAMES = ['Pretend chore', 'Made-up errand', 'Imaginary parcel', 'Sample laundry', 'Fake form']
const PLAN_NAMES = ['Pretend dentist', 'Made-up picnic', 'Imaginary recital', 'Sample brunch', 'Fake rehearsal']
/** Nothing else in a household is called any of these, so finding one on the wall means Money got there. */
const EXPENSE_NAMES = ['Pretend receipt', 'Made-up rent', 'Imaginary takeaway bill', 'Sample ticket refund']
const GROUP_NAMES = ['Pretend holiday fund', 'Made-up cabin kitty', 'Imaginary road trip pot']

/* ------------------------------------------------------------------------------------------------
 * Sketches
 * ---------------------------------------------------------------------------------------------- */

/**
 * How much of a long list to keep: none, a couple, a handful or all of it. fast-check alone keeps most lists
 * short. These are drawn apart from the lists and before them, and start at none, so a list that has nothing to
 * do with a failure is gone in one try, before the ones that matter are cut down item by item.
 */
const MOST = 30
const keep = fc.constantFrom(0, 2, 5, MOST)
const upToMost = <T>(item: fc.Arbitrary<T>) => fc.array(item, { maxLength: MOST, size: 'max' })

/** When a to-do was finished, if it was. The last two are earlier than today, so the wall has dropped them. */
const DONE = ['a second ago', 'at midnight today', 'a moment before midnight', 'last week'] as const
type Done = (typeof DONE)[number]

interface TodoSketch {
  list: TodoList
  shape: Shape
  /** In days from today. Missing for no date. */
  due: number | undefined
  done: Done | undefined
  createdAt: number
}
const todoSketch: fc.Arbitrary<TodoSketch> = fc.record({
  list: fc.constantFrom(...WALL_LISTS),
  shape,
  /* Today, soon, late, and a year either way. */
  due: fc.option(fc.constantFrom(0, 1, -1, 2, -3, 6, -400, 400), { nil: undefined }),
  done: fc.option(fc.constantFrom(...DONE), { nil: undefined, freq: 3 }),
  /* Few enough that some were made at the same moment. */
  createdAt: fc.constantFrom(1, 2, 3),
})

type Pair = [number, number]
const EDGES: Pair[] = [
  /* The edges of the day, and of the hours the wall draws: 07:00 to 22:00. */
  [0, 1],
  [0, 1440],
  [1439, 1440],
  [0, 420],
  [419, 421],
  [1320, 1440],
  [1319, 1321],
  /* An ordinary lunch, to clash with. */
  [720, 780],
]

/**
 * Times from all round the clock, some clashing and some not. They are a fixed list and not any two numbers, as
 * a number is cut down in many small steps, and a failing household has only a minute to be cut down in.
 */
const TIMES: Pair[] = [
  [540, 600],
  [570, 690],
  [600, 615],
  [420, 1320],
  [845, 850],
  [0, 500],
  [480, 481],
  [1000, 1439],
  [1260, 1290],
  [300, 430],
  [1100, 1200],
  [1110, 1170],
  [1115, 1116],
  [1381, 1440],
  [659, 661],
  [60, 120],
]

/** All day, or a start and an end in minutes after midnight, the end later. */
const times = fc.oneof(
  { weight: 2, arbitrary: fc.constant(undefined) },
  { weight: 2, arbitrary: fc.constantFrom(...EDGES) },
  { weight: 5, arbitrary: fc.constantFrom(...TIMES) },
)

interface PlanSketch {
  owner: Owner
  shape: Shape
  /** In days from today. */
  day: number
  times: Pair | undefined
  tentative: boolean
  google: Plan['google']
}
const planSketch: fc.Arbitrary<PlanSketch> = fc.record({
  owner: fc.constantFrom(...OWNERS),
  shape,
  /* Mostly today, so a day gets crowded. Then the other two days the wall draws, and the days either side of them. */
  day: fc.oneof(
    { weight: 5, arbitrary: fc.constant(0) },
    { weight: 4, arbitrary: fc.constantFrom(1, 2) },
    { weight: 1, arbitrary: fc.constantFrom(-1, 3) },
  ),
  times,
  tentative: fc.boolean(),
  google: fc.option(fc.constantFrom('open', 'repeat', 'locked'), { nil: undefined }),
})

const CURRENCIES: Currency[] = ['GBP', 'EUR', 'USD', 'JPY', 'KRW']

interface MoneySketch {
  kind: 'expense' | 'payment'
  pence: number
  currency: Currency
  who: Person
  /** How much of an expense is Mel's, out of a hundred. */
  share: number
  /** Which group it is in, counted round the household's groups. Missing for Home. */
  group: number | undefined
}
const moneySketch: fc.Arbitrary<MoneySketch> = fc.record({
  kind: fc.constantFrom('expense' as const, 'payment' as const),
  /* The least and the most that can be typed, and some between. */
  pence: fc.constantFrom(1234, 1, 99, 100_000, 31_415_926, 999_999_999),
  currency: fc.constantFrom(...CURRENCIES),
  who: fc.constantFrom(...PEOPLE),
  share: fc.constantFrom(50, 0, 100, 33),
  group: fc.option(fc.constantFrom(0, 1, 2), { nil: undefined }),
})

const groupSketch = fc.record({ currency: fc.constantFrom(...CURRENCIES) })

/** A time the wall is on, counted from the minute the clock shows, so the edges are tried: on now, just off, just on. */
const AROUND_NOW: Pair[] = [
  [0, 1],
  [-1, 0],
  [1, 2],
  [-30, 30],
  [-1440, 1440],
  [-600, -300],
  [120, 121],
  [-1000, -2],
  [5, 700],
  [-90, 1],
  [-17, 43],
]
const periodSketch = fc.constantFrom(...AROUND_NOW)

const settingsSketch = fc.record({
  /* None is a real choice: the wall stays off until someone wakes it. */
  periods: fc.array(periodSketch, { maxLength: 4 }),
  wakeMinutes: fc.constantFrom(10, 1, 7, 59, 1439, 1440),
})

/** Days the wall could be looked at, by the date in London. The first is an ordinary Thursday. */
const DAYS = [
  '2027-01-14',
  /* A Monday and a Sunday: weeks start on Monday. */
  '2027-01-18',
  '2027-01-17',
  /* The clocks go forward on Sunday 28 March 2027, and back on Sunday 31 October. Each with the days round it. */
  '2027-03-26',
  '2027-03-27',
  '2027-03-28',
  '2027-03-29',
  '2027-10-29',
  '2027-10-30',
  '2027-10-31',
  '2027-11-01',
  /* The end of a month, of February in a leap year, and of the year the dotted scenes play in. */
  '2027-01-31',
  '2028-02-28',
  '2028-02-29',
  '2027-12-31',
  '2028-01-01',
] as const

/**
 * Times of day, as the home's clock shows them. None is close to the end of a minute, so the minute the clock
 * shows doesn't change while the rules are being checked.
 */
const MOMENTS = [
  /* Mid-morning. */
  '10:20:05',
  /* Early, as the wall's usual morning time starts, and in the evening. */
  '07:30:05',
  '19:45:05',
  /* Where the hours the wall draws begin and end. */
  '06:59:05',
  '07:00:05',
  '21:59:05',
  '22:00:05',
  /* Just before midnight: `aDayLater` then takes the wall across it. */
  '23:59:05',
  /* Just after: the wall waits a minute before asking for the day's quote. Then once it has asked. */
  '00:00:20',
  '00:02:05',
  /* The small hours, when the clocks change. On those two days an hour of this is skipped, or comes twice. */
  '00:59:05',
  '01:30:05',
  '02:30:05',
  '03:00:05',
] as const

/** Quotes, none of them anyone's. The server never sends more than 110 characters. */
const sentence = (length: number, capitals = false) => {
  const words = 'a made-up saying for the pretend wall that nobody real ever said or wrote down anywhere at all, '
  const text = words.repeat(3).slice(0, length).replace(/.$/, '.')
  return capitals ? text.toUpperCase() : text.charAt(0).toUpperCase() + text.slice(1)
}
const LONG_AUTHOR = 'Nobody Real, Pretend Professor of Made-up Sayings at an Imaginary College'
const QUOTES: QuoteAnswer[] = [
  { gives: 'a quote', reply: { quote: 'A made-up saying is better than none.', author: 'Nobody Real' } },
  { gives: 'a failure' },
  { gives: 'nothing', reply: {} },
  { gives: 'nothing', reply: { quote: sentence(40), author: '  ' } },
  /* Where the card steps down a size, and the most there can be, in capitals too, which are wider. */
  ...[75, 76, 90, 91, 110].map((length): QuoteAnswer => ({
    gives: 'a quote',
    reply: { quote: sentence(length), author: 'Nobody Real' },
  })),
  { gives: 'a quote', reply: { quote: sentence(110), author: LONG_AUTHOR } },
  { gives: 'a quote', reply: { quote: sentence(75, true), author: 'Nobody Real' } },
  { gives: 'a quote', reply: { quote: sentence(110, true), author: LONG_AUTHOR } },
  {
    gives: 'a quote',
    reply: { quote: '🧪 Made-up sayings 🎈 can have pictures in them 🦄', author: 'Nobody 🎉 Real' },
  },
]

interface Sketch {
  day: (typeof DAYS)[number]
  moment: (typeof MOMENTS)[number]
  kept: Household['kept']
  on: Household['on']
  live: Live
  quote: QuoteAnswer
  keepPlans: number
  keepTodos: number
  todos: TodoSketch[]
  plans: PlanSketch[]
  groups: { currency: Currency }[]
  money: MoneySketch[]
  settings: { periods: Pair[]; wakeMinutes: number }
}

const sketch: fc.Arbitrary<Sketch> = fc.record({
  day: fc.constantFrom(...DAYS),
  moment: fc.constantFrom(...MOMENTS),
  kept: fc.constantFrom('the device', 'an account'),
  on: fc.constantFrom('always', 'by its times'),
  live: fc.constantFrom('working', 'down', 'suspended', 'closed'),
  quote: fc.constantFrom(...QUOTES),
  /* The short lists first: a failing household is cut down in this order, and the long ones take the time there is. */
  settings: settingsSketch,
  groups: fc.array(groupSketch, { maxLength: 3 }),
  money: fc.array(moneySketch, { maxLength: 8 }),
  keepPlans: keep,
  keepTodos: keep,
  plans: upToMost(planSketch),
  todos: upToMost(todoSketch),
})

/* ------------------------------------------------------------------------------------------------
 * From a sketch to a household
 * ---------------------------------------------------------------------------------------------- */

const WEEK_MS = 7 * 86_400_000
const HOUR_MS = 3_600_000

/**
 * The moment the home's clock shows `time` on `day`. Where the clocks have changed since midnight, that is an
 * hour either side of the time counted from midnight. A time the clocks skip, such as 01:30 on the day they go
 * forward, is taken as an hour later, and one that comes twice as the first of the two.
 */
function momentOf(day: IsoDate, time: string): Date {
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number)
  const counted = startOfDay(day) + ((hours * 60 + minutes) * 60 + seconds) * 1000
  const shows = (moment: number) => inLondon(moment).day === day && inLondon(moment).minute === hours * 60 + minutes
  return new Date([counted, counted - HOUR_MS, counted + HOUR_MS].find(shows) ?? counted)
}

function settle(drawn: Sketch): Household {
  const now = momentOf(drawn.day, drawn.moment)
  const { day: today, minute } = inLondon(now)
  const startOfToday = startOfDay(today)
  const finished: Record<Done, number> = {
    'a second ago': now.getTime() - 1000,
    'at midnight today': startOfToday,
    'a moment before midnight': startOfToday - 1,
    'last week': startOfToday - WEEK_MS,
  }

  const groups = drawn.groups.map((group, index) => ({
    id: `group-${index + 1}`,
    name: `${inTurn(GROUP_NAMES, index)} ${index + 1}`,
    currency: group.currency,
    createdAt: index + 1,
  }))

  const clamp = (value: number) => Math.min(1440, Math.max(0, value))
  const wallTimes = drawn.settings.periods
    .map(([from, to]) => ({ from: clamp(minute + from), to: clamp(minute + to) }))
    /* Pushed against an end of the day, a time can come out empty, and the app would not keep it. */
    .filter(({ from, to }) => to > from)

  return {
    now,
    kept: drawn.kept,
    on: drawn.on,
    live: drawn.live,
    quote: drawn.quote,
    todos: drawn.todos.slice(0, drawn.keepTodos).map((todo, index) => ({
      id: `todo-${index + 1}`,
      list: todo.list,
      title: titled(TODO_NAMES, todo.shape, index + 1),
      createdAt: todo.createdAt,
      ...(todo.due !== undefined && { due: addDays(today, todo.due) }),
      ...(todo.done && { doneAt: finished[todo.done] }),
    })),
    plans: drawn.plans.slice(0, drawn.keepPlans).map((plan, index) => ({
      id: `plan-${index + 1}`,
      owner: plan.owner,
      title: titled(PLAN_NAMES, plan.shape, index + 1),
      date: addDays(today, plan.day),
      ...(plan.times && { start: plan.times[0], end: plan.times[1] }),
      ...(plan.tentative && { tentative: true as const }),
      ...(plan.google && { google: plan.google }),
    })),
    groups,
    money: drawn.money.map((entry, index): Money => {
      const group = entry.group === undefined ? undefined : groups[entry.group % Math.max(1, groups.length)]
      const base = {
        id: `money-${index + 1}`,
        date: addDays(today, -index),
        pence: entry.pence,
        currency: entry.currency,
        createdAt: index + 1,
        ...(group && { group: group.id }),
      }
      if (entry.kind === 'payment') return { kind: 'payment', ...base, from: entry.who }
      const mel = Math.round((entry.pence * entry.share) / 100)
      return {
        kind: 'expense',
        ...base,
        title: `${inTurn(EXPENSE_NAMES, index)} ${index + 1}`,
        paidBy: entry.who,
        shares: { mel, jay: entry.pence - mel },
      }
    }),
    settings: { wallTimes, wakeMinutes: drawn.settings.wakeMinutes },
  }
}

export const household: fc.Arbitrary<Household> = sketch.map(settle)

/* ------------------------------------------------------------------------------------------------
 * In words, for the report of a failure
 * ---------------------------------------------------------------------------------------------- */

const shortened = (text: string) =>
  [...text].length > 60 ? `${[...text].slice(0, 57).join('')}… (${[...text].length} characters)` : text

/** A household as lines a person can read. Long titles are cut short here, and say how long they are. */
export function inWords(home: Household): string[] {
  const { day, minute, second } = inLondon(home.now)
  const period = ({ from, to }: { from: number; to: number }) =>
    `${clock(from)} to ${to === 1440 ? '24:00' : clock(to)}`
  const todo = (one: Todo) =>
    [
      `a to-do for ${one.list}: “${shortened(one.title)}”`,
      one.due && `due ${one.due}`,
      one.doneAt !== undefined && `finished ${new Date(one.doneAt).toISOString()}`,
      `made at ${one.createdAt}`,
    ]
      .filter(Boolean)
      .join(', ')
  const plan = (one: Plan) =>
    [
      `a plan for ${one.owner}: “${shortened(one.title)}”`,
      `on ${one.date}`,
      one.start === undefined || one.end === undefined ? 'all day' : `${clock(one.start)} to ${clock(one.end)}`,
      one.tentative && 'not yet accepted',
      one.google && `from Google (${one.google})`,
    ]
      .filter(Boolean)
      .join(', ')
  const quote =
    home.quote.gives === 'a failure'
      ? 'fails'
      : `answers ${JSON.stringify(home.quote.reply)}${home.quote.gives === 'a quote' ? ` (${[...home.quote.reply.quote].length} characters)` : ''}`
  return [
    `The clock says ${fullDay(day)}, ${clock(minute)}:${String(second).padStart(2, '0')} in London (${home.now.toISOString()}).`,
    `The home is kept on ${home.kept}, and the wall is ${home.on === 'always' ? 'kept on whatever the time' : 'on and off by its times'}.`,
    `Weather and trains are ${home.live}.`,
    ...(home.kept === 'an account' ? [`The quote’s server function ${quote}.`] : []),
    `Wall times: ${home.settings.wallTimes.map(period).join(', ') || 'none'}. Once woken it stays on for ${home.settings.wakeMinutes} min.`,
    `${home.todos.length} to-dos, ${home.plans.length} plans, ${home.money.length} money entries and ${home.groups.length} groups.`,
    ...home.todos.map(todo),
    ...home.plans.map(plan),
    ...home.groups.map((group) => `a money group: “${group.name}”, in ${group.currency}`),
    ...home.money.map((entry) =>
      entry.kind === 'expense'
        ? `an expense: “${entry.title}”, ${entry.pence} in ${entry.currency}`
        : `a payment from ${entry.from}: ${entry.pence} in ${entry.currency}`,
    ),
  ]
}
