import { expect, type Page } from '@playwright/test'
import { spillingCards } from '../../flows/flow.ts'
import { ownerName } from '../../../src/shared/people.ts'
import {
  WALL_LISTS,
  addDays,
  clock,
  daysBetween,
  inLondon,
  longDay,
  shortWeekday,
  startOfDay,
  type Household,
  type IsoDate,
  type Plan,
  type QuoteReply,
  type Todo,
} from './households.ts'
import { SAVED, quoteAsks, type Wall } from './open.ts'

/**
 * The rules that must hold on the wall whatever the household, the outside and the clock. What the wall should
 * show is worked out here on its own, from the made-up household, and never by the app's code.
 *
 * The wall has few roles and names to find things by, so its parts are found by the class names in
 * `src/wall/wall.css`, as `spillingCards` finds its cards.
 */

/** Words the wall only shows when something has broken: a block's own stand-in, and `ErrorFallback`'s page. */
const BROKEN = ['hit a problem', 'Something went wrong']
/** What a sum or a date turns into when it was worked out from something missing. */
const NONSENSE = /\b(NaN|Infinity|undefined|null|Invalid Date)\b/
/** Every currency Money can be in. None of the signs has any business on the wall. */
const MONEY_SIGNS = /[£€$¥₩]/
const QUOTE_CREDIT = 'Quotes by API Ninjas'
/** Words that only the phone app has. A script with either in it is phone code. */
const PHONE_WORDS = ['Settle up', 'Who is using this phone']
/** What the build calls the phone app's own file. */
const PHONE_FILE = /PhoneApp/

/** How long the wall is given to draw what has just reached it, before a broken rule counts. */
const SETTLE_MS = 250

/** The hour grid runs from 07:00 to 22:00. */
const FIRST_MINUTE = 7 * 60
const LAST_MINUTE = 22 * 60
/** Every list of to-dos shows this many, or all it has, before its card shares out the room that is left. */
const LEAST_LISTED = 3

/* ------------------------------------------------------------------------------------------------
 * What the wall should show
 * ---------------------------------------------------------------------------------------------- */

interface TodoShown {
  title: string
  /** The words under it, or null for none. A date further off than tomorrow is only checked for its shape. */
  due: string | null
  late: boolean
  done: boolean
}
interface ListPromised {
  heading: string
  empty: string | null
  todos: TodoShown[]
}

const A_DATE = 'a date'
/** `Fri 5 Mar`, as the wall writes a day that is further off than tomorrow. */
const DATE_WORDS = /^[A-Z][a-z]{2},? \d{1,2} [A-Z][a-z]{2,3}$/

const listName = { ...ownerName, shopping: 'Groceries' }

/**
 * Each list in full, as the wall promises it: open ones first, then what was finished today, both in the order they
 * were added. How many of them it has room for is `sharedFairly`'s to check.
 */
function listsPromised(todos: Todo[], today: IsoDate): ListPromised[] {
  const startOfToday = startOfDay(today)
  const isOpen = (todo: Todo) => todo.doneAt === undefined
  return WALL_LISTS.map((list) => {
    const mine = todos
      .filter((todo) => todo.list === list && (isOpen(todo) || (todo.doneAt ?? 0) >= startOfToday))
      .toSorted(
        (a, b) =>
          Number(!isOpen(a)) - Number(!isOpen(b)) ||
          a.createdAt - b.createdAt ||
          /* Added at the same moment: by id, so that every screen shows the same order. */
          (a.id < b.id ? -1 : 1),
      )
    const due = (todo: Todo): Pick<TodoShown, 'due' | 'late'> => {
      if (!todo.due || !isOpen(todo)) return { due: null, late: false }
      const days = daysBetween(today, todo.due)
      if (days < 0) return { due: days === -1 ? '1 day late' : `${-days} days late`, late: true }
      return { due: days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : A_DATE, late: false }
    }
    return {
      heading: listName[list],
      empty: mine.length > 0 ? null : list === 'shopping' ? 'Nothing to buy' : 'Nothing to do',
      todos: mine.map((todo) => ({ title: todo.title, done: !isOpen(todo), ...due(todo) })),
    }
  })
}

const isTimed = (plan: Plan) => plan.start !== undefined
const onDay = (plans: Plan[], day: IsoDate) => plans.filter((plan) => plan.date === day)
const inOrder = (titles: string[]) => titles.toSorted()

/* ------------------------------------------------------------------------------------------------
 * What the wall does show
 * ---------------------------------------------------------------------------------------------- */

/** One look at the whole wall, taken in the browser in one go so that every rule sees the same moment. */
const look = (page: Page) =>
  page.evaluate(() => {
    const wall = document.querySelector('.wall')
    if (!wall) return null
    const all = (within: Element, selector: string) => [...within.querySelectorAll(selector)]
    const text = (element: Element | null | undefined) => element?.textContent ?? null
    const texts = (within: Element, selector: string) => all(within, selector).map((element) => text(element) ?? '')
    const named = (name: string) => wall.querySelector(`section[aria-label="${name}"]`)

    /* Orange and red, as the browser reports a colour, worked out from the design's own names for them. */
    const probe = document.createElement('i')
    wall.append(probe)
    const trainColours = ['--delay', '--stop', '--failed'].map((name) => {
      probe.style.color = `var(${name})`
      return getComputedStyle(probe).color
    })
    probe.remove()
    const PAINTS = [
      'color',
      'backgroundColor',
      'borderTopColor',
      'borderRightColor',
      'borderBottomColor',
      'borderLeftColor',
      'outlineColor',
      'textDecorationColor',
      'fill',
      'stroke',
      'backgroundImage',
      'boxShadow',
    ] as const
    const trains = named('Trains')
    const describe = (element: Element) =>
      `<${element.tagName.toLowerCase()}${element.className && typeof element.className === 'string' ? ` class="${element.className}"` : ''}> “${(element.textContent ?? '').slice(0, 40)}”`
    const trainColoured: string[] = []
    const pastItsBox: string[] = []
    for (const element of [wall, ...all(wall, '*')]) {
      if (!trains?.contains(element)) {
        for (const part of [null, '::before', '::after']) {
          const style = getComputedStyle(element, part)
          if (part && style.content === 'none') continue
          for (const paint of PAINTS)
            if (trainColours.some((colour) => style[paint].includes(colour)))
              trainColoured.push(`${describe(element)}${part ?? ''} has ${paint} ${style[paint]}`)
        }
      }
      /*
       * Something wider than its box, in a box that doesn't cut it off, is drawn over whatever is beside it.
       * Only widths: a line of text is often a little taller than its line height, and that harms nothing.
       */
      const style = getComputedStyle(element)
      if (!(element instanceof HTMLElement) || style.display === 'inline' || style.display === 'contents') continue
      if (element.scrollWidth > element.clientWidth + 1 && style.overflowX === 'visible')
        pastItsBox.push(`${describe(element)} is ${element.clientWidth} wide and holds ${element.scrollWidth}`)
    }

    const calendar = named('Calendar')
    const todos = named('To-dos')
    const pixels = (length: string) => Number.parseFloat(length)
    /** The height between the end of the last list and the end of the card's inside. */
    const spare = () => {
      const last = todos?.lastElementChild
      if (!todos || !last) return 0
      const { paddingBottom, borderBottomWidth } = getComputedStyle(todos)
      const end = todos.getBoundingClientRect().bottom - pixels(paddingBottom) - pixels(borderBottomWidth)
      return end - last.getBoundingClientRect().bottom
    }
    const quote = named('Quote')
    const saying = quote?.querySelector('blockquote')
    const root = document.documentElement
    return {
      text: (wall as HTMLElement).innerText,
      date: text(wall.querySelector(':scope > header b')),
      time: text(wall.querySelector(':scope > header time')),
      cards: all(wall, 'section').map((section) => section.getAttribute('aria-label')),
      broken: all(document.body, '.broken').length,
      trainColoured,
      pastItsBox,
      scrolls: {
        page: root.scrollWidth > innerWidth || root.scrollHeight > innerHeight || scrollX !== 0 || scrollY !== 0,
        wall: wall.scrollWidth > wall.clientWidth + 1 || wall.scrollHeight > wall.clientHeight + 1,
        /* The two that stand in for weather and trains, which `spillingCards` doesn't know. */
        paused: all(wall, '.paused').some(
          (card) => card.scrollWidth > card.clientWidth + 1 || card.scrollHeight > card.clientHeight + 1,
        ),
      },
      calendar: calendar && {
        dayNames: texts(calendar, '.day-names > *'),
        allDay: calendar.querySelector('.all-day')
          ? all(calendar, '.all-day > div').map((day) =>
              all(day, ':scope > span').map(
                (plan) => `${text(plan)}${plan.classList.contains('tentative') ? ' (tentative)' : ''}`,
              ),
            )
          : null,
        days: all(calendar, '.days > .day').map((day) => ({
          drawn: texts(day, '.plan:not(.more) b'),
          counted: texts(day, '.plan.more b'),
          now: all(day, '.now').map((line) => line.getAttribute('aria-label')),
        })),
        cutTimes: all(calendar, '.plan small').flatMap((time) => {
          const words = document.createRange()
          words.selectNodeContents(time)
          const plan = time.closest('.plan > div')
          const [line, box] = [words.getBoundingClientRect(), plan?.getBoundingClientRect()]
          /* One with no room for its time has none, and nothing of it is drawn. */
          if (!box || line.width === 0) return []
          const inside =
            line.left >= box.left && line.right <= box.right && line.top >= box.top - 1 && line.bottom <= box.bottom + 1
          return inside ? [] : [text(plan)]
        }),
      },
      todos: todos && {
        spare: spare(),
        lists: all(todos, ':scope > div').map((list) => ({
          heading: text(list.querySelector('h2')),
          more: text(list.querySelector('header i')),
          empty: text(list.querySelector(':scope > i')),
          /* The card draws the ones it has no room for too, out of sight, so how tall they would be can be read here. */
          todos: all(list, 'li').map((todo) => ({
            title: text(todo.querySelector('span')),
            due: text(todo.querySelector('small')),
            late: todo.querySelector('small.late') !== null,
            done: todo.classList.contains('done'),
            shown: todo.checkVisibility({ visibilityProperty: true }),
            /* What showing it takes: its own height, and the space above it. */
            needs: todo.getBoundingClientRect().height + pixels(getComputedStyle(todo.parentElement ?? todo).rowGap),
          })),
        })),
      },
      quote: quote && {
        saying: text(saying),
        author: text(quote.querySelector('figcaption')),
        credit: text(quote.querySelector('small')),
        cut: saying ? saying.scrollHeight > saying.clientHeight + 1 : false,
      },
    }
  })

/* ------------------------------------------------------------------------------------------------
 * The rules
 * ---------------------------------------------------------------------------------------------- */

/** Amounts as Money could write them, for those long enough that nothing else on the wall could read the same. */
function amounts(pence: number): string[] {
  const pounds = pence / 100
  const whole = pence >= 100_000 ? [String(pence), pence.toLocaleString('en-GB')] : []
  return pence >= 1000
    ? [pounds.toFixed(2), pounds.toLocaleString('en-GB', { minimumFractionDigits: 2 }), ...whole]
    : whole
}

/** Nothing of Money is on the wall: no sign of a currency, no amount, and no name of an expense or a group. */
function noMoney(text: string, home: Household, where: string) {
  const names = [
    ...home.groups.map((group) => group.name),
    ...home.money.flatMap((entry) => ('title' in entry ? [entry.title] : [])),
  ]
  for (const name of names) expect(text, `${where} has “${name}”, which is Money’s`).not.toContain(name)
  for (const entry of home.money)
    for (const amount of amounts(entry.pence))
      expect(text, `${where} has ${amount}, an amount of Money’s`).not.toContain(amount)
}

/** The scripts already read, and whether each has phone code in it. One list for the whole run: a build never changes. */
const readScripts = new Map<string, boolean>()

/** The wall never loads phone code: not the phone app's own file, and no script with the phone's words in it. */
export async function noPhoneCode({ page, requests }: Wall) {
  const scripts = [...new Set(requests.filter((address) => new URL(address).pathname.endsWith('.js')))]
  expect(scripts.length, 'the wall loaded some scripts').toBeGreaterThan(0)
  for (const address of scripts) {
    expect(address, 'the wall asked for the phone app’s own file').not.toMatch(PHONE_FILE)
    if (!readScripts.has(address)) {
      const script = await (await page.context().request.get(address)).text()
      readScripts.set(
        address,
        PHONE_WORDS.some((words) => script.includes(words)),
      )
    }
    expect(readScripts.get(address), `the wall loaded ${address}, which has phone code in it`).toBe(false)
  }
}

/**
 * Proves `noPhoneCode` could fail: the phone app does load a file by that name, with those words in it. Without
 * this, a build that named or split its files another way would make the rule pass whatever the wall loaded.
 */
export async function phoneCodeCanBeTold(page: Page, address: string) {
  const scripts: string[] = []
  page.on('request', (request) => scripts.push(request.url()))
  await page.goto(address)
  await expect(page.getByRole('button', { name: ownerName.jay, exact: true })).toBeVisible()
  const phone = scripts.filter((script) => PHONE_FILE.test(script))
  expect(phone.length, 'the phone app loads a file named after it').toBeGreaterThan(0)
  const code = await Promise.all(phone.map(async (script) => (await page.context().request.get(script)).text()))
  for (const words of PHONE_WORDS)
    expect(
      code.some((script) => script.includes(words)),
      `the phone app’s file has “${words}” in it`,
    ).toBe(true)
}

/**
 * Everything that must be true of a wall that is showing. `quote` is the quote that should be on it, if any.
 * The wall may be a moment behind what has just reached it, so a look that breaks a rule is taken once more,
 * a moment later, before it counts.
 */
export async function check(wall: Wall, quote: QuoteReply | null) {
  const { page, home } = wall
  await page.evaluate(async () => void (await document.fonts.ready))
  const looked = async () => {
    const at = await page.evaluate(() => Date.now())
    const seen = await look(page)
    if (!seen) throw new Error('The wall is not on the page')
    compare(seen, home, at, quote)
    expect(await spillingCards(page), 'a card lets something run past its edge').toEqual([])
  }
  await looked().catch(async () => {
    await page.waitForTimeout(SETTLE_MS)
    await looked()
  })

  expect(wall.errors, 'the wall threw or logged an error').toEqual([])
  expect(wall.asked.money, 'the wall asked the server for Money').toEqual([])
  expect(wall.asked.quote, 'the wall asks for the quote once, and not in the first minute of a day').toBe(
    quoteAsks(wall, home.now.getTime()),
  )
  if (home.kept === 'an account') {
    /* Where the home comes from a server, the wall's own copy of it holds no Money either. */
    const saved = (await page.evaluate((key) => localStorage.getItem(key), SAVED)) ?? ''
    const { money = [], groups = [] } = JSON.parse(saved) as { money?: unknown[]; groups?: unknown[] }
    expect([...money, ...groups], 'the wall’s saved copy holds Money').toEqual([])
    noMoney(saved, home, 'the wall’s saved copy')
  }
  await noPhoneCode(wall)
}

/**
 * The to-dos card is shared fairly and filled. After their first three the lists take turns to show one more, in the
 * wall's order, and one only misses its turn when its next to-do is too tall for what is left by then. So what is
 * spare now, and what every turn after that one took, must come to less than that to-do needs.
 */
function sharedFairly({ lists, spare }: NonNullable<Seen['todos']>) {
  const shown = lists.map(({ todos }) => todos.filter((todo) => todo.shown).length)
  lists.forEach(({ heading, more, todos }, list) => {
    const count = shown[list] ?? 0
    expect(
      todos.map((todo) => todo.shown),
      `${heading} shows its first to-dos, with none skipped`,
    ).toEqual(todos.map((_, place) => place < count))
    expect(count, `${heading} shows at least three, or all it has`).toBeGreaterThanOrEqual(
      Math.min(LEAST_LISTED, todos.length),
    )
    expect(more, `${heading} counts the rest`).toBe(todos.length > count ? `+${todos.length - count} more` : null)
    const next = todos[count]
    if (!next) return
    const takenLater = lists.flatMap((other, place) =>
      other.todos.slice(Math.max(LEAST_LISTED, place < list ? count + 1 : count), shown[place]),
    )
    expect(
      takenLater.reduce((sum, { needs }) => sum + needs, spare),
      `${heading} leaves out “${next.title}”, and there was room for it at its turn`,
    ).toBeLessThan(next.needs)
  })
}

type Seen = NonNullable<Awaited<ReturnType<typeof look>>>

function compare(seen: Seen, home: Household, at: number, quote: QuoteReply | null) {
  const { day: today, minute } = inLondon(at)

  /* Nothing broken, blank or nonsense. */
  for (const words of BROKEN) expect(seen.text, 'a block shows that it broke').not.toContain(words)
  expect(seen.broken, 'a block shows that it broke').toBe(0)
  expect(seen.text, 'the wall shows something that isn’t a real value').not.toMatch(NONSENSE)
  expect({ date: seen.date, time: seen.time }, 'the wall shows the day and the time').toEqual({
    date: longDay(today),
    time: clock(minute),
  })
  expect(seen.cards, 'the wall has its cards, and a quote only when there is one').toEqual([
    'Calendar',
    'To-dos',
    'Weather',
    'Trains',
    ...(quote ? ['Quote'] : []),
  ])

  /* Nothing scrolls, and nothing runs past its edge. */
  expect(seen.scrolls, 'nothing scrolls or is cut off').toEqual({ page: false, wall: false, paused: false })
  expect(seen.pastItsBox, 'something runs past the edge of its own box').toEqual([])

  /* Money, and the trains' colours. */
  expect(seen.text, 'the wall shows a sign for money').not.toMatch(MONEY_SIGNS)
  noMoney(seen.text, home, 'the wall')
  expect(seen.trainColoured, 'orange or red is used outside the trains').toEqual([])

  /* The quote, with its credit, or no sign of one. */
  if (quote)
    expect(seen.quote, 'the quote is shown in full, with its credit').toEqual({
      saying: quote.quote.trim(),
      author: quote.author.trim(),
      credit: QUOTE_CREDIT,
      cut: false,
    })
  else expect(seen.text, 'the credit is shown with no quote').not.toContain(QUOTE_CREDIT)

  /* To-dos: each list in its order, then how much of each there is room for. */
  if (!seen.todos) throw new Error('The wall has no to-dos')
  expect(
    seen.todos.lists.map(({ heading, empty, todos }) => ({
      heading,
      empty,
      todos: todos.map(({ title, due, late, done }) => ({
        title,
        due: due && DATE_WORDS.test(due) ? A_DATE : due,
        late,
        done,
      })),
    })),
    'each list has its to-dos, in order',
  ).toEqual(listsPromised(home.todos, today))
  sharedFairly(seen.todos)

  /* The calendar: three days on the hour grid. */
  const days = [0, 1, 2].map((offset) => addDays(today, offset))
  const calendar = seen.calendar
  if (!calendar) throw new Error('The wall has no calendar')
  expect(calendar.dayNames, 'the calendar names its three days').toEqual([
    'Today',
    ...days.slice(1).map((day) => `${shortWeekday(day)} ${Number(day.slice(8))}`),
  ])
  const allDay = days.map((day) =>
    onDay(home.plans, day)
      .filter((plan) => !isTimed(plan))
      .map((plan) => `${plan.title}${plan.tentative ? ' (tentative)' : ''}`),
  )
  expect(calendar.allDay?.map(inOrder) ?? null, 'every all-day plan is shown on its day').toEqual(
    allDay.some((plans) => plans.length > 0) ? allDay.map(inOrder) : null,
  )
  expect(calendar.days.length, 'the hour grid has three days').toBe(days.length)
  days.forEach((day, index) => {
    const timed = onDay(home.plans, day).filter(isTimed)
    const { drawn = [], counted = [], now = [] } = calendar.days[index] ?? {}
    const titles = timed.map((plan) => plan.title)
    for (const title of drawn) expect(titles, `“${title}” is drawn on ${day}, which has no such plan`).toContain(title)
    expect(new Set(drawn).size, `a plan is drawn twice on ${day}`).toBe(drawn.length)
    for (const count of counted)
      expect(count, 'a slot that stands for several plans says how many').toMatch(/^\+[1-9]\d*$/)
    const inCounts = counted.reduce((sum, count) => sum + Number(count), 0)
    expect(
      { drawn: drawn.length, counted: inCounts, all: drawn.length + inCounts },
      `every timed plan on ${day} is drawn or counted`,
    ).toEqual({ drawn: drawn.length, counted: inCounts, all: timed.length })
    /* Two clashing plans sit side by side. Only from the third on are they counted. */
    if (timed.length <= 2) expect(counted, `${day} has too few plans to count any`).toEqual([])
    expect(now, 'the now line is on today, between 07:00 and 22:00').toEqual(
      index === 0 && minute >= FIRST_MINUTE && minute < LAST_MINUTE ? [`Now, ${clock(minute)}`] : [],
    )
  })
  expect(calendar.cutTimes, 'a plan’s time is cut off').toEqual([])
}
