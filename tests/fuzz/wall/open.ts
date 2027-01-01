import { expect, type BrowserContext, type Page } from '@playwright/test'
import { signInWall } from '../../flows/account.ts'
import { watchErrors } from '../../flows/flow.ts'
import { storedName } from '../../../src/shared/people.ts'
import { serveLive } from '../../flows/live.ts'
import { inLondon, startOfDay, addDays, type Household, type Plan, type QuoteAnswer, type Todo } from './households.ts'

/**
 * Opens the wall on a made-up household, by the same pretend means the wall flows use: the browser's own storage
 * for a home kept on the device, `signInWall` and a pretend server for one kept with an account, and `serveLive`
 * for the weather and trains. Nothing here reaches the internet.
 */

/** The address the second build in `playwright.fuzz.config.ts` is given for its server, which is pretend. */
const SERVER = 'hub.example.test'

/**
 * Where each build of the app answers. `account` is the one that asks a pretend server, as
 * `tests/flows/account.ts` describes: the config hands its address to the wall's project.
 */
export interface Builds {
  device: string
  account: string
}

/** Where the app keeps its copy of the home on a device. */
export const SAVED = 'hub-data-v1'

const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }

/** A wall that has been opened, with everything the rules need to know about what it did. */
export interface Wall {
  page: Page
  home: Household
  /** Every error the app has thrown or logged. */
  errors: string[]
  /** The address of everything the browser has asked for. */
  requests: string[]
  /** How often the wall has asked for the quote of the day, and for any table of Money. */
  asked: { quote: number; money: string[] }
  /** What the quote's server function does from now on. */
  quote: QuoteAnswer
  /** When someone last woke the wall by touching it, by the wall's own clock. */
  wokenAt?: number
}

/** The wall's account as `signInWall` leaves it on the device: `WALL_SUB` is `{"sub":"wall"}` in base64. */
const WALL_SUB = 'eyJzdWIiOiJ3YWxsIn0'
const WALL_USER = {
  id: 'wall',
  aud: 'authenticated',
  email: 'wall@example.com',
  app_metadata: {},
  user_metadata: {},
  created_at: '2027-01-01T00:00:00Z',
}

const iso = (moment: number) => new Date(moment).toISOString()

/* Rows as the database holds them: see `src/shared/data/rows.ts`. */
const todoRow = (todo: Todo) => ({
  id: todo.id,
  list: todo.list === 'shopping' ? todo.list : storedName[todo.list],
  title: todo.title,
  due: todo.due ?? null,
  done_at: todo.doneAt === undefined ? null : iso(todo.doneAt),
  created_at: iso(todo.createdAt),
})
const planRow = (plan: Plan) => ({
  id: plan.id,
  owner: storedName[plan.owner],
  title: plan.title,
  date: plan.date,
  start_min: plan.start ?? null,
  end_min: plan.end ?? null,
  tentative: plan.tentative ?? false,
  google: plan.google ?? null,
})
const moneyRow = (entry: Household['money'][number]) => ({
  id: entry.id,
  kind: entry.kind,
  date: entry.date,
  pence: entry.pence,
  created_at: iso(entry.createdAt),
  title: entry.kind === 'expense' ? entry.title : null,
  paid_by: entry.kind === 'expense' ? storedName[entry.paidBy] : null,
  share_meldee: entry.kind === 'expense' ? entry.shares.mel : null,
  share_jaye: entry.kind === 'expense' ? entry.shares.jay : null,
  from_person: entry.kind === 'payment' ? storedName[entry.from] : null,
  group_id: entry.group ?? null,
  currency: entry.currency,
  category: null,
})

/** The pretend server holds the household. Money is there too, and the wall must never ask for it. */
async function serveHome(context: BrowserContext, wall: Omit<Wall, 'page'>) {
  const { home, asked } = wall
  /* Signs the wall in and answers everything else. Added first, so the answers below are tried before its own. */
  await signInWall(context, null)
  await context.route(
    (url) => url.hostname === SERVER,
    (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      const json = (body: unknown) => route.fulfill({ json: body, headers })
      if (request.method() === 'OPTIONS') return route.fallback()
      if (path.endsWith('/rest/v1/todos')) return json(home.todos.map(todoRow))
      if (path.endsWith('/rest/v1/plans')) return json(home.plans.map(planRow))
      if (path.endsWith('/rest/v1/settings'))
        return json({ id: true, wall_times: home.settings.wallTimes, wake_minutes: home.settings.wakeMinutes })
      /* Answered in full, so that a wall which asked would go on to show it, and the rules would see that too. */
      if (path.endsWith('/rest/v1/money') || path.endsWith('/rest/v1/groups')) {
        asked.money.push(path)
        return json(
          path.endsWith('/money')
            ? home.money.map(moneyRow)
            : home.groups.map((group) => ({ ...group, created_at: iso(group.createdAt) })),
        )
      }
      /*
       * A wall left on for a day outlives its sign-in, and asks for a new one. The flows' pretend server never
       * has to give one, as no flow runs that long.
       */
      if (path === '/auth/v1/token')
        return json({
          access_token: `a.${WALL_SUB}.c`,
          refresh_token: 'r',
          token_type: 'bearer',
          expires_in: 86_400,
          user: WALL_USER,
        })
      if (path.endsWith('/functions/v1/quote')) {
        asked.quote += 1
        const { quote } = wall
        return quote.gives === 'a failure'
          ? route.fulfill({ status: 502, json: { error: 'unavailable' }, headers })
          : json(quote.reply)
      }
      return route.fallback()
    },
  )
}

/** Whether the wall should be showing at `at`, going by the home's wall times and when it was last woken. */
function shouldBeOn({ home, wokenAt }: Wall, at: number): boolean {
  if (home.on === 'always') return true
  const { minute } = inLondon(at)
  if (home.settings.wallTimes.some(({ from, to }) => minute >= from && minute < to)) return true
  return wokenAt !== undefined && at - wokenAt < home.settings.wakeMinutes * 60_000
}

const wallClock = (page: Page) => page.evaluate(() => Date.now())

/**
 * The wall is dark outside its times, and on inside them. Where it is dark, it is woken with a touch, as a
 * person would, so that there is something to check.
 */
export async function seeWall(wall: Wall) {
  const { page } = wall
  const at = await wallClock(page)
  if (shouldBeOn(wall, at)) {
    await expect(page.getByRole('button', { name: 'Open or close the test panel' }), 'the wall is on').toBeVisible()
  } else {
    const wake = page.getByRole('button', { name: 'Wake the wall' })
    await expect(wake, 'the wall is dark outside its times').toBeVisible()
    await expect(page.locator('.wall'), 'the wall is dark outside its times').toHaveCount(0)
    await wake.click()
    wall.wokenAt = at
  }
  await expect(page.locator('.wall'), 'the wall is showing').toBeVisible()
}

/** Opens the wall on `home`, and waits until the household and what the outside gives have reached it. */
export async function openWall(context: BrowserContext, home: Household, builds: Builds): Promise<Wall> {
  await context.clock.install({ time: home.now })
  await serveLive(context, home.live, home.now)
  const errors = watchErrors(context)
  const requests: string[] = []
  context.on('request', (request) => requests.push(request.url()))
  const opened = { home, errors, requests, asked: { quote: 0, money: [] }, quote: home.quote }

  const account = home.kept === 'an account'
  const { todos, plans, groups, money, settings } = home
  /* Opened first: the empty page a new one starts as has no storage, and what is added below would throw there. */
  const page = await context.newPage()
  if (account) await serveHome(context, opened)
  else
    await page.addInitScript(
      ([key, data]) => {
        /* Only the first time, as a phone in the same browser would have left it. */
        if (localStorage.getItem(key) === null) localStorage.setItem(key, data)
      },
      [SAVED, JSON.stringify({ todos, plans, groups, money, settings })] as const,
    )

  const wall: Wall = { ...opened, page }
  await page.goto(
    `${account ? builds.account : builds.device}/wall?rotate=0${home.on === 'always' ? '&on=always' : ''}`,
  )
  /* With an account, the home arrives from the server, and is saved on the device when it has. */
  if (account) await page.waitForFunction((key) => localStorage.getItem(key) !== null, SAVED)
  await seeWall(wall)

  const weather = page.getByRole('region', { name: 'Weather' })
  const trains = page.getByRole('region', { name: 'Trains' })
  await expect(weather).toContainText(home.live === 'down' ? 'Weather unavailable' : '8°')
  await expect(trains).toContainText(
    {
      working: 'East Acton · Central',
      down: 'Live train times paused',
      suspended: '✕ No service',
      closed: 'No more trains tonight',
    }[home.live],
  )
  if (quoteAsks(wall, await wallClock(page)) > 0)
    await expect.poll(() => wall.asked.quote, 'the wall asks for the day’s quote').toBe(1)
  return wall
}

/**
 * How many times the wall should have asked for the quote by `at`: once when it starts showing, but not in the
 * first minute of a day, and never without an account to ask as.
 */
export function quoteAsks({ home }: Wall, at: number): number {
  return home.kept === 'an account' && inLondon(at).minute > 0 ? 1 : 0
}

/**
 * The wall is left as it is until a few seconds past the next midnight, as one left running would be. Whatever
 * it asks for then, the quote's server function fails: yesterday's quote must go, and no new one comes.
 */
export async function untilAfterMidnight(wall: Wall) {
  const { page } = wall
  const at = await wallClock(page)
  const midnight = startOfDay(addDays(inLondon(at).day, 1))
  wall.quote = { gives: 'a failure' }
  await page.clock.fastForward(midnight + 15_000 - at)
  await seeWall(wall)
}
