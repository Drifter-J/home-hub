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

/** The hour grid runs from 07:00 to 22:00, and the wall lists three of anything before it counts the rest. */
const FIRST_MINUTE = 7 * 60
const LAST_MINUTE = 22 * 60
const MOST_LISTED = 3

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
interface ListShown {
  heading: string
  more: string | null
  empty: string | null
  todos: TodoShown[]
}

const A_DATE = 'a date'
/** `Fri 5 Mar`, as the wall writes a day that is further off than tomorrow. */
const DATE_WORDS = /^[A-Z][a-z]{2},? \d{1,2} [A-Z][a-z]{2,3}$/

const listName = { ...ownerName, shopping: 'Groceries' }

/** Each list as the wall promises it: open ones first, by date, then what was finished today; three, then a count. */
function listsPromised(todos: Todo[], today: IsoDate): ListShown[] {
  const startOfToday = startOfDay(today)
  const isOpen = (todo: Todo) => todo.doneAt === undefined
  return WALL_LISTS.map((list) => {
    const mine = todos
      .filter((todo) => todo.list === list && (isOpen(todo) || (todo.doneAt ?? 0) >= startOfToday))
      .toSorted(
        (a, b) =>
          Number(!isOpen(a)) - Number(!isOpen(b)) ||
          (a.due ?? '9999').localeCompare(b.due ?? '9999') ||
          a.createdAt - b.createdAt,
      )
    const due = (todo: Todo): Pick<TodoShown, 'due' | 'late'> => {
      if (!todo.due || !isOpen(todo)) return { due: null, late: false }
      const days = daysBetween(today, todo.due)
      if (days < 0) return { due: days === -1 ? '1 day late' : `${-days} days late`, late: true }
      return { due: days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : A_DATE, late: false }
    }
    return {
      heading: listName[list],
      more: mine.length > MOST_LISTED ? `+${mine.length - MOST_LISTED} more` : null,
      empty: mine.length > 0 ? null : list === 'shopping' ? 'Nothing to buy' : 'Nothing to do',
      todos: mine.slice(0, MOST_LISTED).map((todo) => ({ title: todo.title, done: !isOpen(todo), ...due(todo) })),
    }
  })
}

const isTimed = (plan: Plan) => plan.start !== undefined
const onDay = (plans: Plan[], day: IsoDate) => plans.filter((plan) => plan.date === day)
const inOrder = (titles: string[]) => titles.toSorted()

/** A listed day as the wall promises it: all-day plans first, then by start; three, then a count, or "Free". */
function listedDay(plans: Plan[], day: IsoDate) {
  const mine = onDay(plans, day).toSorted((a, b) => (a.start ?? -1) - (b.start ?? -1))
  return {
    heading: `${shortWeekday(day)} ${Number(day.slice(8))}`,
    plans: mine.slice(0, MOST_LISTED).map((plan) => ({
      title: plan.title,
      when: `${plan.start === undefined ? 'All day' : clock(plan.start)}${plan.tentative ? '?' : ''}`,
      tentative: plan.tentative === true,
    })),
    notes: mine.length > MOST_LISTED ? [`+${mine.length - MOST_LISTED} more`] : mine.length === 0 ? ['Free'] : [],
  }
}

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
        next: all(calendar, '.next-days > div').map((day) => ({
          heading: text(day.querySelector('h3')),
          plans: all(day, ':scope > p').map((plan) => ({
            title: text(plan.querySelector('b')),
            when: text(plan.querySelector('small')),
            tentative: plan.classList.contains('tentative'),
          })),
          notes: texts(day, ':scope > i'),
        })),
      },
      todos:
        todos &&
        all(todos, ':scope > div').map((list) => ({
          heading: text(list.querySelector('h2')),
          more: text(list.querySelector('header i')),
          empty: text(list.querySelector(':scope > i')),
          todos: all(list, 'li').map((todo) => ({
            title: text(todo.querySelector('span')),
            due: text(todo.querySelector('small')),
            late: todo.querySelector('small.late') !== null,
            done: todo.classList.contains('done'),
          })),
        })),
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

  /* To-dos: each list, with what it leaves out counted. */
  const lists = listsPromised(home.todos, today)
  expect(
    seen.todos?.map((list) => ({
      ...list,
      todos: list.todos.map((todo) => (todo.due && DATE_WORDS.test(todo.due) ? { ...todo, due: A_DATE } : todo)),
    })),
    'each list shows its first three to-dos and counts the rest',
  ).toEqual(lists)

  /* The calendar: three days on the hour grid, then four listed. */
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
  expect(calendar.next, 'each later day lists its first three plans and counts the rest').toEqual(
    [3, 4, 5, 6].map((offset) => listedDay(home.plans, addDays(today, offset))),
  )
}
