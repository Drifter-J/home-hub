import { mkdir, writeFile } from 'node:fs/promises'
import { expect, test as base, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { serveLive, type Live } from './live.ts'

export { expect } from '@playwright/test'

/**
 * One part of a flow, as a person would describe it: `title` names it and `description` says what happens.
 * Every flow is written in steps, so a failure names the part that broke.
 */
export type Step = (title: string, description: string, body: () => Promise<void>) => Promise<void>

/**
 * `TUTORIAL=1` (as `npm run tutorial` sets) replays the flows at a pace a person can follow and saves each
 * as a video: a card introduces every step, a pointer shows where each tap lands, and typing is letter by letter.
 * The checks still run, so a tutorial can't show something the app doesn't do.
 */
const TUTORIAL = process.env.TUTORIAL === '1'
const COVERAGE = process.env.COVERAGE === '1'
const CARD_MS = 2600
const TAP_MS = 700
const LOOK_MS = 1200
const KEY_MS = 55
/* Between two touches of a finger that is moving, which are 10 pixels apart. */
const DRAG_MS = 60
/* White, so it is never mistaken for a person's colour or a train's. */
const TAP_MARK =
  'width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; background: rgba(255, 255, 255, 0.35)'

/** The longest side of a saved video, in pixels. The wall is drawn at 1920, which makes files too big to share. */
const LONGEST_SIDE = 1280

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * The card that introduces a step. Sized from the page's shorter side, so it reads as well on the wall as on a phone.
 * Black and white only: the app's colours each mean a person or a train.
 */
const card = (title: string, description: string) => `
  <div style="position: fixed; inset: 0; display: grid; place-content: center; padding: 8vmin;
    background: rgba(0, 0, 0, 0.6); backdrop-filter: blur(10px); font-family: 'Geist Variable', system-ui, sans-serif">
    <div style="max-width: 84vmin; padding: 6vmin; border-radius: 4vmin; background: black; border: 1px solid rgba(255, 255, 255, 0.25);
      color: white; text-align: center">
      <div style="font-size: 6.4vmin; font-weight: 700; letter-spacing: -0.02em">${escapeHtml(title)}</div>
      <div style="padding-top: 2.4vmin; font-size: 4.1vmin; line-height: 1.4; color: rgba(255, 255, 255, 0.75)">
        ${escapeHtml(description)}
      </div>
    </div>
  </div>`

/** `phone-keep-to-dos-and-a-shopping-list`, from the project and the flow's title. */
const fileName = (project: string, title: string) =>
  `${project}-${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`

type Ran = Awaited<ReturnType<Page['coverage']['stopJSCoverage']>>[number]

interface Flow {
  step: Step
  /** Whether weather and trains answer. Change it for a file or a group with `test.use({ live: 'down' })`. */
  live: Live
  servedLive: void
  noErrors: void
  recorded: void
  covered: void
}

export const test = base.extend<Flow>({
  step: async ({ page }, provide) => {
    await provide((title, description, body) =>
      base.step(title, async () => {
        if (TUTORIAL) {
          await page.screencast.showOverlay(card(title, description), { duration: CARD_MS })
          await page.waitForTimeout(CARD_MS)
        }
        await body()
        /* Time to see what the step did before the next card covers it. */
        if (TUTORIAL) await page.waitForTimeout(LOOK_MS)
      }),
    )
  },
  live: ['working', { option: true }],
  /* Every flow gets its weather and trains from `live.ts`, never from the internet. */
  servedLive: [
    async ({ context, live }, provide) => {
      await serveLive(context, live)
      await provide()
    },
    { auto: true },
  ],
  /* A flow fails if the app throws or logs an error, even when every check on screen passed. */
  noErrors: [
    async ({ context }, provide) => {
      const errors = watchErrors(context)
      await provide()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
  /* In tutorial mode, the flow's own page is recorded from before it opens until the flow ends. */
  recorded: [
    async ({ page }, provide, testInfo) => {
      if (!TUTORIAL) return provide()
      const { width, height } = page.viewportSize() ?? { width: 390, height: 844 }
      const shrink = Math.min(1, LONGEST_SIDE / Math.max(width, height))
      const size = { width: Math.round((width * shrink) / 2) * 2, height: Math.round((height * shrink) / 2) * 2 }
      /* The first card is shown before the app opens. Give it a dark page to sit on, like the app's. */
      await page.evaluate(() => (document.documentElement.style.background = 'black'))
      await page.screencast.start({ path: `tutorials/${fileName(testInfo.project.name, testInfo.title)}.webm`, size })
      await page.screencast.showActions({ duration: TAP_MS, style: { point: TAP_MARK, title: 'display: none' } })
      await provide()
      await page.screencast.stop()
    },
    { auto: true },
  ],
  /* For `npm run coverage`: notes which of the app's code every page ran, for `tests/coverage/provider.mjs` to count. */
  covered: [
    async ({ context, page }, provide, testInfo) => {
      if (!COVERAGE) return provide()
      const pages: Page[] = []
      const ran: Ran[] = []
      const start = (opened: Page) => opened.coverage.startJSCoverage({ resetOnNavigation: false })
      const collect = async (opened: Page) => void ran.push(...(await opened.coverage.stopJSCoverage()))
      const started: Promise<void>[] = []
      const watch = (opened: Page) => {
        pages.push(opened)
        started.push(start(opened))
        /* The browser forgets what a page ran once it loads again, so it is collected just before. */
        const reload = opened.reload.bind(opened)
        opened.reload = async (options) => {
          await collect(opened)
          await start(opened)
          return reload(options)
        }
      }
      watch(page)
      context.on('page', watch)
      await Promise.all(started)
      await provide()
      await Promise.all(started)
      await Promise.all(pages.map(collect))
      const ours = ran.filter(({ url }) => new URL(url).pathname.startsWith('/src/'))
      await mkdir('coverage/flows', { recursive: true })
      await writeFile(`coverage/flows/${testInfo.testId}.json`, JSON.stringify(ours))
    },
    { auto: true },
  ],
})

/** Every error the app throws or logs in `context` from now on. The list grows as they happen. */
export function watchErrors(context: BrowserContext): string[] {
  const errors: string[] = []
  context.on('weberror', (thrown) => errors.push(thrown.error().message))
  context.on('console', (message) => {
    /* The browser logs each request an outside service refuses. Flows take those services down on purpose. */
    const outside = !message.location().url.startsWith('http://127.0.0.1')
    const refused = outside && message.text().startsWith('Failed to load resource')
    if (message.type() === 'error' && !refused) errors.push(message.text())
  })
  return errors
}

/** Today as the app stores it, such as `2027-01-14`, by the home's clock. */
export const isoToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' }).format(new Date())

/** What the app calls each person on screen, and how it stores them. */
const storedAs = { Mel: 'mel', Jay: 'jay' } as const
export type Person = keyof typeof storedAs

/** Opens the app the way a phone does the first time: it asks who is using it, then shows Home. */
export async function openPhone(page: Page, as: Person = 'Jay') {
  await page.goto('/')
  await page.getByRole('button', { name: as }).click()
}

/**
 * Opens the phone app with things already in it, as `src/shared/data/types.ts` describes them. For flows about
 * what a full day looks like, where adding everything by hand would hide what is being shown.
 */
export async function openPhoneWith(page: Page, saved: object, path = '/', as: Person = 'Jay') {
  await page.addInitScript(
    ([data, me]) => {
      /* Only the first time, so that a reload keeps what the flow has changed since. */
      if (localStorage.getItem('hub-me')) return
      localStorage.setItem('hub-me', me)
      localStorage.setItem('hub-data-v1', data)
    },
    [JSON.stringify(saved), storedAs[as]] as const,
  )
  await page.goto(path)
}

/** Types into a field, replacing what was there. Flows use this instead of `fill`, so one place sets the pace. */
export async function write(field: Locator, text: string) {
  if (!TUTORIAL) return field.fill(text)
  await field.fill('')
  await field.pressSequentially(text, { delay: KEY_MS })
}

/**
 * Picks a time as a person does: opens the field, taps the hour and the minute, then Done. For a field that
 * holds a start and an end, `part` says which of the two to set.
 */
export async function pickTime(field: Locator, time: string, part?: 'Starts' | 'Ends') {
  const page = field.page()
  const sheet = page.getByRole('dialog').filter({ has: page.getByRole('radiogroup', { name: 'Hour' }) })
  const [hour = '', minute = ''] = time.split(':')
  await field.click()
  if (part) await sheet.getByRole('button', { name: part }).click()
  await sheet.getByRole('radiogroup', { name: 'Hour' }).getByRole('radio', { name: hour }).click()
  await sheet.getByRole('radiogroup', { name: 'Minute' }).getByRole('radio', { name: minute }).click()
  await sheet.getByRole('button', { name: /^Done/ }).click()
  await expect(sheet).toBeHidden()
}

/** Picks a day such as `2027-01-15` as a person does: opens the field, goes to the month, then taps the day. */
export async function pickDate(field: Locator, date: string) {
  const page = field.page()
  const sheet = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Next month' }) })
  const day = new Date(`${date}T00:00:00Z`)
  const wanted = Date.UTC(day.getUTCFullYear(), day.getUTCMonth())
  const words = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  await field.click()
  for (;;) {
    const shown = Date.parse(`1 ${await sheet.getByRole('heading', { level: 3 }).innerText()} UTC`)
    if (shown === wanted) break
    await sheet.getByRole('button', { name: shown < wanted ? 'Next month' : 'Previous month' }).click()
  }
  await sheet.getByRole('button', { name: words.format(day), exact: true }).click()
  await expect(sheet).toBeHidden()
}

interface Point {
  x: number
  y: number
}

/**
 * Puts a finger on the screen. It is moved a touch at a time, as the browser's own ready-made swipe does nothing on
 * Linux, where CI runs.
 */
export async function fingerDown(page: Page, from: Point) {
  const browser = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) =>
    browser.send('Input.dispatchTouchEvent', { type, touchPoints })
  let at = from
  await touch('touchStart', [at])
  return {
    async moveTo(to: Point) {
      const start = at
      const touches = Math.ceil(Math.hypot(to.x - start.x, to.y - start.y) / 10)
      for (let i = 1; i <= touches; i += 1) {
        const part = i / touches
        at = { x: start.x + (to.x - start.x) * part, y: start.y + (to.y - start.y) * part }
        await touch('touchMove', [at])
        if (TUTORIAL) await page.waitForTimeout(DRAG_MS)
      }
    },
    async lift() {
      await touch('touchEnd', [])
      await browser.detach()
    },
  }
}

const boxOf = async (part: Locator) => {
  const box = await part.boundingBox()
  if (!box) throw new Error('It is not on the page')
  return box
}

/** Swipes a row left with a finger, far enough to uncover what is behind it. */
export async function swipeLeft(row: Locator) {
  const box = await boxOf(row)
  const from = { x: Math.round(box.x + box.width * 0.7), y: Math.round(box.y + box.height / 2) }
  const finger = await fingerDown(row.page(), from)
  await finger.moveTo({ ...from, x: from.x - 120 })
  await finger.lift()
}

/**
 * Swipes down with a finger that starts on a part, such as a sheet's title, to the bottom of the screen. Give `by` to
 * stop sooner: the finger then rests before it is lifted, so only how far it went can count, not how fast.
 */
export async function swipeDown(part: Locator, by?: number) {
  const page = part.page()
  /* Presses nothing. It waits until the part has stopped moving, as a sheet does once it is open. */
  await part.click({ trial: true })
  const box = await boxOf(part)
  const from = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
  const bottom = (page.viewportSize()?.height ?? 844) - 4
  const finger = await fingerDown(page, from)
  await finger.moveTo({ ...from, y: by === undefined ? bottom : from.y + by })
  if (by !== undefined) await page.waitForTimeout(400)
  await finger.lift()
}

/** Taps the dimmed screen behind a sheet: above it, where every sheet leaves room, and beside any message there. */
export const tapBehind = (page: Page) => page.touchscreen.tap(8, 44)

/** Puts a finger on the grip at the end of a row. */
export async function holdGrip(row: Locator) {
  const box = await boxOf(row.getByRole('button', { name: /^Move / }))
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  return { at, finger: await fingerDown(row.page(), at) }
}

/** Drags a row by its grip into the place of another on the same list. Both have to be on the screen. */
export async function dragTo(row: Locator, other: Locator) {
  const [from, to] = [await boxOf(row), await boxOf(other)]
  const { at, finger } = await holdGrip(row)
  /* Until its edge meets the far edge of the other, which is right whatever height the two are. */
  const by = to.y > from.y ? to.y + to.height - from.y - from.height : to.y - from.y
  await finger.moveTo({ ...at, y: at.y + by })
  await finger.lift()
}

/** Nothing may be wider than the phone: no sideways scrolling. */
export async function expectFitsPhone(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

/** The wall's cards that let something run past their edge. None may: there is no scrolling on the wall. */
export const spillingCards = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.calendar,.todos,.weather,.trains,.quote')]
      .filter((block) => block.scrollHeight > block.clientHeight + 1 || block.scrollWidth > block.clientWidth + 1)
      .map((block) => block.className),
  )
