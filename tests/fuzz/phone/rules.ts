import { expect, type Page } from '@playwright/test'
import { expectFitsPhone } from '../../flows/flow.ts'
import {
  LISTS,
  TODAY,
  asShown,
  balanceWords,
  clock,
  dayWords,
  dueNow,
  eventOf,
  groupShown,
  inOrder,
  isOpen,
  learn,
  listName,
  matching,
  moneyShown,
  newModel,
  openOn,
  otherPerson,
  ownerName,
  tabName,
  type Model,
  type MoneyEntry,
  type Person,
  type Saved,
} from './model.ts'

/** The rules that must hold after everything a person does on the phone, whatever they did before. */

/** Words the app only shows when something has broken. The first two are `ErrorFallback`'s and `PhoneApp`'s own. */
const BROKEN = ['Something went wrong', 'This screen hit a problem']
/** What a sum or a date turns into when it was worked out from something missing. */
const NONSENSE = /\b(NaN|undefined|Invalid Date)\b/

/** How many months of entries Money draws at first, and adds with each "Show older". */
const MONTHS_AT_A_TIME = 6

/**
 * A quick look at the page as it stands, for any moment, a sheet open or not: no error page, nothing blank,
 * nothing that reads as nonsense, and nothing wider than the phone.
 */
export async function glance(page: Page) {
  const text = await page.evaluate(() => document.body.innerText)
  for (const words of BROKEN) expect(text, 'the app shows its error page').not.toContain(words)
  expect(text.trim(), 'the page is blank').not.toBe('')
  expect(text, 'the page shows something that isn’t a real value').not.toMatch(NONSENSE)
  await expectFitsPhone(page)
}

/** What the phone has saved, read as the app's own storage holds it. */
async function readSaved(page: Page, model: Model): Promise<{ saved: Saved; me: string | null }> {
  const { data, me } = await page.evaluate(() => ({
    data: localStorage.getItem('hub-data-v1'),
    me: localStorage.getItem('hub-me'),
  }))
  /* Nothing is written until the first change, and the app reads what is missing as empty lists and the usual settings. */
  const saved = data === null ? {} : (JSON.parse(data) as Partial<Saved>)
  return { saved: { ...newModel(model.me).saved, ...saved }, me }
}

const main = (page: Page) => page.getByRole('main')

/** Home lists every open to-do that is due today or late. */
async function homeShows(page: Page, model: Model) {
  const due = main(page).getByRole('region', { name: 'Due today' })
  const todos = dueNow(model.saved.todos.map((todo) => asShown(model.saved, todo)))
  await expect(due.getByRole('listitem'), 'Home lists what is due').toHaveCount(todos.length)
  for (const todo of todos)
    await expect(due.getByRole('button', { name: `Tick off ${todo.title}`, exact: true })).toBeVisible()
}

/** To-dos counts what is left on each list, then what was finished today, and has a row for every one, in order. */
async function todosShows(page: Page, model: Model) {
  const todos = model.saved.todos.map((todo) => asShown(model.saved, todo))
  const done = todos.filter((todo) => !isOpen(todo))
  await expect(main(page).getByRole('heading', { level: 2 }), 'To-dos counts each list').toHaveText([
    ...LISTS.map((list) => `${listName(list)} · ${todos.filter((todo) => todo.list === list && isOpen(todo)).length}`),
    ...(done.length > 0 ? [`Done today · ${done.length}`] : []),
  ])
  for (const todo of todos) {
    const tick = `${isOpen(todo) ? 'Tick off' : 'Untick'} ${todo.title}`
    const circle = page.getByRole('button', { name: tick, exact: true })
    await expect(main(page).locator(circle), `To-dos shows “${todo.title}”`).toBeVisible()
    /* One that is in the calendar at a time says so, until it is late or done. */
    const start = eventOf(model.saved, todo)?.start
    if (start === undefined || !isOpen(todo) || (todo.due ?? TODAY) < TODAY) continue
    const row = main(page).getByRole('listitem').filter({ has: circle })
    await expect(row, `To-dos says when “${todo.title}” is`).toContainText(`, ${clock(start)}`)
  }
  for (const list of LISTS) {
    const ticks = main(page)
      .getByRole('region', { name: listName(list), exact: true })
      .getByRole('button', { name: /^Tick off / })
    expect(
      await ticks.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label'))),
      `${listName(list)} is in order, the newest at the bottom`,
    ).toEqual(openOn(todos, list).map((todo) => `Tick off ${todo.title}`))
  }
}

/** The Calendar's summary names the day it shows and counts that day's plans. */
async function calendarShows(page: Page, model: Model) {
  const plans = model.saved.plans.filter((plan) => plan.date === model.day).length
  const count = plans === 0 ? 'no plans' : plans === 1 ? '1 plan' : `${plans} plans`
  await expect(
    main(page).getByText(`${dayWords(model.day)} · ${count}`, { exact: true }),
    'the Calendar counts the day’s plans',
  ).toBeVisible()
}

/** What the search card on screen asks for. While it is closed, that is everything. */
async function findShown(page: Page, me: Person): Promise<{ search: string; addedBy: Person | 'anyone' }> {
  const card = main(page).getByRole('region', { name: 'Find an expense' })
  if (!(await card.isVisible())) return { search: '', addedBy: 'anyone' }
  const search = await card.getByRole('searchbox', { name: 'Search by name' }).inputValue()
  const label = await card.getByRole('group', { name: 'Added by' }).getByRole('button', { pressed: true }).innerText()
  return { search, addedBy: label === 'Anyone' ? 'anyone' : label === 'You' ? me : otherPerson(me) }
}

/**
 * Money's balance is the one worked out from the saved entries. It lists the entries that match the search, and
 * every one while there is no search on screen.
 */
async function moneyShows(page: Page, model: Model, saved: Saved) {
  const group = groupShown(model)
  const entries = saved.money.filter((entry) => entry.group === group?.id)
  const balance = main(page).getByRole('region', { name: 'Balance' })
  await expect(balance, 'the balance is the one the saved entries add up to').toHaveText(
    /* As the card's text runs together: each line and its figure. */
    balanceWords(entries, model.me, group?.currency ?? 'GBP').join(''),
  )
  await expect(main(page).getByRole('button', { name: `Group, ${group?.name ?? 'Home'}`, exact: true })).toBeVisible()

  const rows = main(page).getByRole('listitem')
  const mine = moneyShown(model)
  if (mine.length === 0) return expect(rows, 'Money lists no entries').toHaveCount(0)
  const { search, addedBy } = await findShown(page, model.me)
  const found = matching(mine, search, addedBy)
  const months = [...new Set(found.map((entry: MoneyEntry) => entry.date.slice(0, 7)))].toSorted().toReversed()
  /* The rest are a tap on "Show older" away. How many of those taps there have been is the screen's own business. */
  const older = await main(page).getByRole('button', { name: 'Show older' }).isVisible()
  const drawn = older ? await main(page).getByRole('heading', { level: 2 }).count() : months.length
  if (older)
    expect(
      drawn % MONTHS_AT_A_TIME === 0 && drawn < months.length,
      'Money offers older months only when there are some',
    ).toBe(true)
  const listed = found.filter((entry) => months.indexOf(entry.date.slice(0, 7)) < drawn)
  await expect(rows, 'Money lists the entries that match').toHaveCount(listed.length)
}

/** Settings shows who is using the phone and the wall's times as they were saved. */
async function settingsShows(page: Page, model: Model) {
  const { wallTimes, wakeMinutes } = model.saved.settings
  const pressed = (group: string) =>
    main(page).getByRole('group', { name: group }).getByRole('button', { pressed: true })
  await expect(pressed('Who is using this phone')).toHaveText(ownerName[model.me])
  await expect(main(page).getByRole('button', { name: /^From, / })).toHaveText(wallTimes.map(({ from }) => clock(from)))
  await expect(main(page).getByRole('button', { name: /^Until, / })).toHaveText(wallTimes.map(({ to }) => clock(to)))
  await expect(pressed('When someone wakes it, stay on for')).toHaveText(`${wakeMinutes} min`)
}

/**
 * Everything that must be true once an action is over. `errors` is what the app has thrown or logged so far.
 * The saved data is compared first, as it explains most of what could be wrong on screen.
 */
export async function check(page: Page, model: Model, errors: string[]) {
  const { saved, me } = await readSaved(page, model)
  learn(model, saved)
  expect(inOrder(saved), 'the saved data is what the actions should have left').toEqual(inOrder(model.saved))
  expect(me, 'the phone remembers who is using it').toBe(model.me)
  expect(errors, 'the app threw or logged an error').toEqual([])

  await expect(page.getByRole('dialog'), 'every sheet is closed').toHaveCount(0)
  await screenShows(page, model, saved)
}

/**
 * The tab on screen is the one the model expects, it passes `glance`, and it shows what was saved. `saved` is
 * what the phone's storage holds, when the caller has already read it.
 */
export async function screenShows(page: Page, model: Model, saved?: Saved) {
  /* After a reload or a change of tab the screen takes a moment to draw. */
  await main(page).getByRole('heading', { level: 1 }).waitFor()
  const tabs = page.getByRole('navigation', { name: 'Main' })
  await expect(tabs.getByRole('link', { name: tabName(model, model.tab), exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(
    tabs.getByRole('link', { name: tabName(model, 'To-dos'), exact: true }),
    'the To-dos tab counts your own late to-dos',
  ).toBeVisible()
  await glance(page)

  if (model.tab === 'Home') await homeShows(page, model)
  else if (model.tab === 'To-dos') await todosShows(page, model)
  else if (model.tab === 'Calendar') await calendarShows(page, model)
  else if (model.tab === 'Money') await moneyShows(page, model, saved ?? (await readSaved(page, model)).saved)
  else await settingsShows(page, model)
}
