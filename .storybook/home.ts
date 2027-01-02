import { mocked } from 'storybook/test'
import { splitEqually } from '../src/shared/data/money'
import { EMPTY } from '../src/shared/data/parse'
import type { GoogleStatus } from '../src/shared/data/google'
import {
  setMe,
  updateHub,
  useAlone,
  useAuth,
  useGoogle,
  useMoneyKnown,
  useSync,
  type AuthState,
  type SyncState,
} from '../src/shared/data/store'
import type { Currency, Expense, HubData, MoneyEntry, Payment, Plan, Todo } from '../src/shared/data/types'
import { addDays, isoDate } from '../src/shared/dates'
import { useTrains, useWeather, type TrainBoard } from '../src/shared/live/hooks'
import type { Quote } from '../src/shared/live/quote'
import type { LineStatus, Train } from '../src/shared/live/trains'
import type { Live } from '../src/shared/live/useLive'
import { useQuote } from '../src/shared/live/useQuote'
import type { Hour } from '../src/shared/live/weather'
import type { Person } from '../src/shared/people'
import { useNow } from '../src/shared/useNow'

/**
 * A pretend home for the stories: sample plans, to-dos, money, weather and trains, and `given`, which hands them to
 * a screen. Nothing here is real, and none of it is ever asked of the internet.
 */

/** The moment every story is set in, a Wednesday at midday. The picture test sets its browser's clock to the same. */
export const NOW = new Date(2026, 11, 30, 12, 0)

/** A day as the app stores it, counted from the stories' today. */
export const day = (offset: number, from = NOW) => isoDate(addDays(from, offset))
const at = (hour: number, minute = 0) => hour * 60 + minute

/* ------------------------------------------------------------------------------------------------
 * Saved data
 * ---------------------------------------------------------------------------------------------- */

/** A full few days: plans before, during and after midday, two that overlap, one all day and one not yet accepted. */
export const plansFrom = (from = NOW): Plan[] => [
  { id: 'bins', owner: 'jay', title: 'Bins out', date: day(0, from) },
  { id: 'pottery', owner: 'mel', title: 'Pottery class', date: day(0, from), start: at(9), end: at(10, 30) },
  { id: 'dentist', owner: 'jay', title: 'Dentist', date: day(0, from), start: at(11), end: at(12, 30) },
  { id: 'run', owner: 'mel', title: 'Run club', date: day(0, from), start: at(15), end: at(16) },
  {
    id: 'cinema',
    owner: 'both',
    title: 'Cinema',
    date: day(0, from),
    start: at(15, 30),
    end: at(17, 30),
    tentative: true,
    google: 'open',
  },
  { id: 'ramen', owner: 'both', title: 'Ramen night', date: day(0, from), start: at(19), end: at(20, 30) },
  { id: 'haircut', owner: 'jay', title: 'Haircut', date: day(1, from), start: at(10), end: at(10, 45) },
  { id: 'dinner', owner: 'both', title: 'Dinner with friends', date: day(1, from), start: at(19), end: at(22) },
  { id: 'holiday', owner: 'both', title: 'Bank holiday', date: day(2, from) },
  { id: 'brunch', owner: 'both', title: 'Brunch', date: day(2, from), start: at(11), end: at(12, 30) },
  { id: 'swim', owner: 'mel', title: 'Swimming', date: day(3, from), start: at(8), end: at(9) },
  { id: 'market', owner: 'both', title: 'Farmers’ market', date: day(3, from), start: at(10), end: at(11) },
  { id: 'film', owner: 'jay', title: 'Film club', date: day(3, from), start: at(18), end: at(20) },
  { id: 'calls', owner: 'jay', title: 'Call home', date: day(3, from), start: at(20, 30), end: at(21) },
  {
    id: 'boiler-service',
    owner: 'both',
    title: 'Boiler service',
    date: day(4, from),
    start: at(8),
    end: at(9),
    tentative: true,
  },
]
export const PLANS = plansFrom()

/** One word of 100 characters with nowhere to break, as a title pasted from a web address can be. */
export const LONG_WORD = `${'Unbrokenword'.repeat(8)}Ends`

/** The same in Korean. */
const KOREAN_LONG_WORD = `${'띄어쓰기없는제목'.repeat(12)}끝입니다`

/** The long word everywhere the calendar writes a title: all day, and on the hour grid alone and side by side. */
export const LONG_WORD_PLANS: Plan[] = [
  { id: 'word-all-day', owner: 'jay', title: LONG_WORD, date: day(0) },
  { id: 'word-short', owner: 'mel', title: LONG_WORD, date: day(0), start: at(9), end: at(9, 30) },
  { id: 'word-tall', owner: 'both', title: LONG_WORD, date: day(0), start: at(13), end: at(15) },
  { id: 'word-all-day-narrow', owner: 'both', title: LONG_WORD, date: day(1), tentative: true },
  { id: 'word-hour', owner: 'jay', title: LONG_WORD, date: day(1), start: at(10), end: at(11) },
  { id: 'word-beside', owner: 'mel', title: LONG_WORD, date: day(2), start: at(10), end: at(12) },
  { id: 'word-beside-too', owner: 'jay', title: LONG_WORD, date: day(2), start: at(10, 30), end: at(11, 15) },
]

/**
 * Plans not yet accepted in the two narrow columns, with the widest times there are: alone at each height a plan is
 * drawn, and side by side. The question mark is the only sign on a time that its plan is not settled. Where three
 * plans clash there is no room for a time, so they have none.
 */
export const TENTATIVE_PLANS: Plan[] = [
  { id: 'viewing', owner: 'both', title: 'Flat viewing', date: day(1), start: at(8), end: at(8, 30), tentative: true },
  { id: 'lunch', owner: 'both', title: 'Lunch', date: day(1), start: at(12), end: at(13), tentative: true },
  { id: 'walk', owner: 'mel', title: 'Walk', date: day(1), start: at(14), end: at(16), tentative: true },
  { id: 'tea', owner: 'jay', title: 'Tea', date: day(1), start: at(14), end: at(16) },
  { id: 'call', owner: 'both', title: 'Call', date: day(1), start: at(14), end: at(16) },
  { id: 'match', owner: 'jay', title: 'Match', date: day(1), start: at(18), end: at(20), tentative: true },
  { id: 'gym', owner: 'mel', title: 'Gym', date: day(2), start: at(10), end: at(12) },
  { id: 'coffee', owner: 'both', title: 'Coffee', date: day(2), start: at(10), end: at(12), tentative: true },
  { id: 'gig', owner: 'both', title: 'Gig', date: day(2), start: at(20), end: at(22), tentative: true },
]

/**
 * Korean titles, short and long, at every height a plan is drawn and side by side, and one of 100 letters with no space.
 * Stories never ask Google for its font, so here they are in whichever Korean font the computer has.
 */
export const koreanPlansFrom = (from = NOW): Plan[] => [
  { id: 'ko-all-day', owner: 'both', title: '분리수거 하는 날', date: day(0, from) },
  { id: 'ko-half', owner: 'jay', title: '장보기', date: day(0, from), start: at(8), end: at(8, 30) },
  { id: 'ko-hour', owner: 'mel', title: '치과 예약', date: day(0, from), start: at(9), end: at(10) },
  { id: 'ko-tall', owner: 'both', title: KOREAN_LONG_WORD, date: day(0, from), start: at(12), end: at(15) },
  { id: 'ko-beside', owner: 'jay', title: '기타 연습', date: day(0, from), start: at(17), end: at(18) },
  { id: 'ko-beside-too', owner: 'mel', title: '요가', date: day(0, from), start: at(17), end: at(18) },
  {
    id: 'ko-hour-narrow',
    owner: 'both',
    title: '친구들과 저녁 식사',
    date: day(1, from),
    start: at(19),
    end: at(20),
    tentative: true,
  },
  {
    id: 'ko-hour-and-half',
    owner: 'jay',
    title: '도서관에 책 반납하기',
    date: day(2, from),
    start: at(10),
    end: at(11, 30),
  },
  {
    id: 'ko-two-hours',
    owner: 'mel',
    title: '공원에서 자전거 타고 점심 먹기',
    date: day(2, from),
    start: at(14),
    end: at(16),
  },
]
export const koreanTodosFrom = (from = NOW): Todo[] => [
  { id: 'ko-milk', list: 'shopping', title: '귀리 우유', createdAt: from.getTime() },
  { id: 'ko-plants', list: 'jay', title: '화분에 물 주기', createdAt: from.getTime(), due: day(0, from) },
  { id: 'ko-window', list: 'mel', title: '잘 닫히지 않는 창문을 집주인에게 물어보기', createdAt: from.getTime() },
]

/** A plan only Google can change, and one day of a plan that repeats. */
export const LOCKED_PLAN: Plan = {
  id: 'locked',
  owner: 'mel',
  title: 'Team lunch',
  date: day(0),
  start: at(13),
  end: at(14),
  google: 'locked',
}
export const REPEATING_PLAN: Plan = {
  id: 'repeat',
  owner: 'jay',
  title: 'Yoga',
  date: day(0),
  start: at(18),
  end: at(19),
  google: 'repeat',
}

/** Every list with something on it: late, due today, due later, undated, and one finished this morning. */
export const todosFrom = (from = NOW): Todo[] => {
  let writtenAt = from.getTime() - 3 * 86_400_000
  /* Each a moment after the one before, so a list shows them in this order. */
  const todo = (id: string, list: Todo['list'], title: string, more: Partial<Todo> = {}): Todo => ({
    id,
    list,
    title,
    createdAt: (writtenAt += 1),
    ...more,
  })
  return [
    todo('milk', 'shopping', 'Oat milk'),
    todo('lemons', 'shopping', 'Lemons'),
    todo('liquid', 'shopping', 'Washing-up liquid'),
    todo('bulbs', 'shopping', 'Light bulbs for the hall'),
    todo('railcard', 'mel', 'Renew the railcard', { due: day(-2, from) }),
    todo('boiler', 'mel', 'Book the boiler service', { due: day(0, from) }),
    todo('parcel', 'mel', 'Post the parcel', { due: day(3, from) }),
    todo('plants', 'jay', 'Water the plants', { due: day(1, from) }),
    todo('landlord', 'jay', 'Ask the landlord about the window that will not close properly'),
    todo('recycling', 'jay', 'Take out the recycling', { doneAt: from.getTime() - 3_600_000 }),
  ]
}
export const TODOS = todosFrom()

/**
 * To-dos that are in the calendar, each with the id of its plan: one at a time today, one all day, one whose title
 * wraps beside a long date, one that is late, and one only Google can change.
 */
const CALENDAR_PLANS: Plan[] = [
  { id: 'todo-parcel', owner: 'jay', title: 'Collect the parcel', date: day(0), start: at(14), end: at(14, 30) },
  { id: 'todo-form', owner: 'jay', title: 'Send the form back', date: day(1) },
  {
    id: 'todo-keys',
    owner: 'jay',
    title: 'Hand the spare keys back to the neighbours',
    date: day(14),
    start: at(10),
    end: at(11),
    google: 'open',
  },
  { id: 'todo-meter', owner: 'jay', title: 'Read the meter', date: day(-1), start: at(9), end: at(10) },
  {
    id: 'todo-viewing',
    owner: 'mel',
    title: 'View the allotment',
    date: day(3),
    start: at(11),
    end: at(12),
    google: 'locked',
  },
]

/** Two late on one person's list and one on the other's, above one due today, which isn't late yet. */
export const LATE_TODOS: Todo[] = [
  { id: 'late-books', list: 'jay', title: 'Return the library books', createdAt: 1, due: day(-12) },
  { id: 'late-tax', list: 'jay', title: 'Pay the council tax', createdAt: 2, due: day(-1) },
  { id: 'late-bath', list: 'jay', title: 'Clean the bathroom', createdAt: 3, due: day(0) },
  { id: 'late-laundry', list: 'mel', title: 'Pick up the laundry', createdAt: 4, due: day(-2) },
]

/** When a sample to-do was written down: three days ago, in the order given. */
const writtenDown = (order: number) => NOW.getTime() - 3 * 86_400_000 + order

/** A to-do whose title is one long word, with a late date under it, and one that is finished. */
export const LONG_WORD_TODOS: Todo[] = [
  { id: 'word-late', list: 'mel', title: LONG_WORD, createdAt: writtenDown(1), due: day(-1) },
  { id: 'word-plain', list: 'jay', title: LONG_WORD, createdAt: writtenDown(2) },
  { id: 'word-done', list: 'shopping', title: LONG_WORD, createdAt: writtenDown(3), doneAt: NOW.getTime() - 3_600_000 },
]

/**
 * The tallest to-dos there can be, and more on every list than the three it always shows: every title two lines long
 * and every one of them late.
 */
export const FULL_LISTS: Todo[] = (['mel', 'jay', 'shopping'] as const).flatMap((list, row) =>
  Array.from({ length: 4 + row }, (_, i) => ({
    id: `${list}-chore-${i}`,
    list,
    title: `Pretend chore ${i + 1} that takes two lines`,
    createdAt: writtenDown(i),
    due: day(-1),
  })),
)

/** To-dos on one line each, as many on each list as it is given. */
const shortTodos = (counts: Record<Todo['list'], number>): Todo[] =>
  (['mel', 'jay', 'shopping'] as const).flatMap((list) =>
    Array.from({ length: counts[list] }, (_, i) => ({
      id: `${list}-short-${i}`,
      list,
      title: `${list === 'shopping' ? 'Sample item' : 'Small job'} ${i + 1}`,
      createdAt: writtenDown(i),
    })),
  )
/** More on every list than the wall has room for. */
export const LONG_LISTS = shortTodos({ mel: 20, jay: 20, shopping: 20 })
/** One list far longer than the others, which leave it most of the room. */
export const UNEVEN_LISTS = shortTodos({ mel: 1, jay: 30, shopping: 5 })

const made = NOW.getTime() - 40 * 86_400_000
const expense = (
  id: string,
  date: string,
  title: string,
  pence: number,
  paidBy: Person,
  more: Partial<Expense> = {},
): Expense => ({
  kind: 'expense',
  id,
  date,
  title,
  pence,
  paidBy,
  shares: splitEqually(pence, paidBy),
  currency: 'GBP',
  createdAt: made + id.length,
  addedBy: paidBy,
  ...more,
})
const payment = (id: string, date: string, from: Person, pence: number, currency: Currency = 'GBP'): Payment => ({
  kind: 'payment',
  id,
  date,
  from,
  pence,
  currency,
  createdAt: made + id.length,
  addedBy: from,
})

/** A trip with its own currency, beside the costs at home. */
export const TRIP = { id: 'trip', name: 'Lisbon trip', currency: 'EUR', createdAt: made } as const
/** A group with nothing in it yet. */
export const NEW_GROUP = { id: 'ski', name: 'Ski week', currency: 'EUR', createdAt: made + 1 } as const

/** Two months at home, paid by each, split in every way, with one payment back. */
export const HOME_MONEY: MoneyEntry[] = [
  expense('groceries', day(-1), 'Groceries', 6420, 'jay'),
  expense('electricity', day(-3), 'Electricity', 8850, 'mel'),
  expense('takeaway', day(-6), 'Takeaway', 3150, 'jay', { shares: { mel: 3150, jay: 0 } }),
  payment('paid-back', day(-9), 'mel', 2500),
  expense('cinema', day(-14), 'Cinema tickets', 2400, 'mel', { category: 'Entertainment' }),
  expense('cleaner', day(-33), 'Window cleaner', 3000, 'jay', { shares: { mel: 1000, jay: 2000 } }),
  expense('broadband', day(-36), 'Broadband', 3200, 'mel'),
]
export const TRIP_MONEY: MoneyEntry[] = [
  expense('flat', day(-20), 'Flat for four nights', 42000, 'mel', { currency: 'EUR', group: TRIP.id }),
  expense('tram', day(-19), 'Tram passes', 1360, 'jay', { currency: 'EUR', group: TRIP.id }),
  expense('taxi', day(-21), 'Taxi to the airport', 3800, 'jay', { group: TRIP.id }),
]

/** The home most stories show. */
export const FULL: HubData = {
  ...EMPTY,
  plans: PLANS,
  todos: TODOS,
  groups: [TRIP],
  money: [...HOME_MONEY, ...TRIP_MONEY],
}

/** A home with to-dos that are in the calendar. */
export const IN_CALENDAR: HubData = {
  ...EMPTY,
  plans: CALENDAR_PLANS,
  todos: CALENDAR_PLANS.map(({ id, owner, title, date }, order) => ({
    id,
    list: owner === 'mel' ? 'mel' : 'jay',
    title,
    due: date,
    createdAt: writtenDown(order),
  })),
}

/* ------------------------------------------------------------------------------------------------
 * Weather and trains
 * ---------------------------------------------------------------------------------------------- */

/** Two days of forecast by the hour, from the start of `from`'s day. `change` says how an hour differs from mild and dry. */
export function forecast(change: (hour: number) => Partial<Hour> = () => ({}), from = NOW): Hour[] {
  return Array.from({ length: 48 }, (_, i) => {
    const hour = i % 24
    return {
      time: `${day(Math.floor(i / 24), from)}T${String(hour).padStart(2, '0')}:00`,
      degrees: 8,
      feelsLike: 6,
      rainChance: 10,
      code: 2,
      isDay: hour >= 8 && hour < 16,
      ...change(hour),
    }
  })
}
export const MILD = forecast()
export const RAINY = forecast((hour) => (hour >= 12 && hour < 18 ? { rainChance: 80, code: 61 } : { code: 3 }))
export const WARM = forecast(() => ({ degrees: 24, feelsLike: 25, code: 0, rainChance: 0 }))

const train = (minutes: number, to: string): Train => ({ seconds: minutes * 60, minutes, to })
const CENTRAL = [train(2, 'Hainault'), train(9, 'Epping'), train(15, 'Epping')]
const MILDMAY = [train(4, 'Stratford'), train(19, 'Stratford')]
const good: LineStatus = { level: 'good', text: 'Good service', reason: '' }
const minor: LineStatus = {
  level: 'minor',
  text: 'Minor delays',
  reason: 'Minor delays due to an earlier signal failure.',
}
const severe: LineStatus = {
  level: 'severe',
  text: 'Severe delays',
  reason: 'Severe delays while a faulty train is moved.',
}
const suspended: LineStatus = {
  level: 'severe',
  text: 'Suspended',
  reason: 'No service while we fix a signal failure.',
}
const ended: LineStatus = { level: 'ended', text: 'Service ended', reason: '' }

export const RUNNING: TrainBoard = {
  trains: { central: CENTRAL, mildmay: MILDMAY },
  status: { central: good, mildmay: good },
}
/** One line a little late, which is orange. */
export const DELAYED: TrainBoard = { ...RUNNING, status: { central: good, mildmay: minor } }
/** Trains still running on a line with a serious fault, which is red. */
export const BADLY_DELAYED: TrainBoard = { ...RUNNING, status: { central: severe, mildmay: good } }
/** No trains at all from one station, so the wall suggests the other. */
export const STOPPED: TrainBoard = {
  trains: { central: [], mildmay: MILDMAY },
  status: { central: suspended, mildmay: good },
}
/** Both lines shut for the night. */
export const ENDED: TrainBoard = { trains: { central: [], mildmay: [] }, status: { central: ended, mildmay: ended } }

/* Made up for the stories, so nobody is credited with words they never said. */
export const QUOTE: Quote = {
  quote: 'Home is the place where the kettle is always about to go on.',
  author: 'A. Sample',
}
/** 85 characters, which the wall draws a size smaller. */
export const MEDIUM_QUOTE: Quote = {
  quote: 'However far the day takes you, the best part of it is the walk back to your own door.',
  author: 'A. Sample',
}
/** 109 characters, the longest the server sends, with a long name under it. */
export const LONG_QUOTE: Quote = {
  quote:
    'Nobody remembers the day the shelves went up, only that the books have had somewhere to live ever since then.',
  author: 'Somebody With A Very Long Name Indeed',
}

/* ------------------------------------------------------------------------------------------------
 * Handing them to a screen
 * ---------------------------------------------------------------------------------------------- */

/** `loading` is before the first answer, and `failed` after a try that didn't work with nothing to fall back on. */
type Answer<T> = T | 'loading' | 'failed'
const liveOf = <T>(answer: Answer<T>, now: Date): Live<T> =>
  answer === 'loading' || answer === 'failed'
    ? { value: null, at: 0, failed: answer === 'failed' }
    : { value: answer, at: now.getTime(), failed: false }

/* The same object each time, as the store gives: a screen that is handed a new one draws again without end. */
const ON_THIS_DEVICE: AuthState = { status: 'local' }
const WITH_AN_ACCOUNT: AuthState = { status: 'ready', role: 'jay' }
const ALL_SENT: SyncState = { waiting: 0, heldUp: false, problem: null, refused: 0 }

/** Google Calendar connected, both calendars chosen, and updated five minutes before the stories' midday. */
export const SYNCING: GoogleStatus = { connected: true, ready: true, syncedAt: NOW.getTime() - 5 * 60_000 }

export interface Given {
  /** What is saved. Anything left out is empty. */
  hub?: Partial<HubData>
  /** `shared` is signed in to an online account. Without it everything stays on the device, as the stories' own data does. */
  shared?: boolean
  /** What the hub knows about Google Calendar. Null until it has answered, and always without an account. */
  google?: GoogleStatus | null
  /** Changes that haven't reached the database, or the reason one was refused. */
  sync?: Partial<SyncState>
  /** Nobody else has an account, so deleting this one deletes everything. */
  alone?: boolean
  /** False until Money has been fetched for the first time. */
  moneyKnown?: boolean
  weather?: Answer<Hour[]>
  trains?: Answer<TrainBoard>
  quote?: Quote | null
  now?: Date
  /** The phone's tab, as the address has it after `#/`: `calendar`, `todos`, `money` or `more`. */
  tab?: string
}

/**
 * Sets what a story's screen is given. Call it from the story's `beforeEach`. Whatever it isn't told is the same every
 * time: an empty home at midday on the stories' day, with mild weather, trains running and no quote.
 */
export function given({
  hub,
  shared = false,
  google = null,
  sync,
  alone = false,
  moneyKnown = true,
  weather = MILD,
  trains = RUNNING,
  quote = null,
  now = NOW,
  tab = '',
}: Given = {}) {
  updateHub(() => ({ ...EMPTY, ...hub }))
  mocked(useAuth).mockReturnValue(shared ? WITH_AN_ACCOUNT : ON_THIS_DEVICE)
  mocked(useGoogle).mockReturnValue(google)
  mocked(useSync).mockReturnValue(sync ? { ...ALL_SENT, ...sync } : ALL_SENT)
  mocked(useAlone).mockReturnValue(alone)
  mocked(useMoneyKnown).mockReturnValue(moneyKnown)
  mocked(useNow).mockReturnValue(now)
  mocked(useWeather).mockReturnValue(liveOf(weather, now))
  mocked(useTrains).mockReturnValue(liveOf(trains, now))
  mocked(useQuote).mockReturnValue(quote)
  /* Not `location.hash`, which Storybook would take for a move to another story. */
  history.replaceState(history.state, '', `${location.pathname}${location.search}#/${tab}`)
}

/** Whose phone it is, or nobody's yet. The app only has a way to say who, so "nobody" is said the way another tab would. */
export function signedInAs(person: Person | null) {
  if (person) return setMe(person)
  localStorage.removeItem('hub-me')
  dispatchEvent(new StorageEvent('storage', { key: 'hub-me', newValue: null }))
}
