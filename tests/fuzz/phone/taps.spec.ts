import { test } from '@playwright/test'
import * as fc from 'fast-check'
import { watchErrors } from '../../flows/flow.ts'
import { serveLive } from '../../flows/live.ts'
import { LANES, RUNS, tryCases, type Attempt } from '../fuzz.ts'
import { action, perform, type Action } from './actions.ts'
import { PEOPLE, START, newModel, ownerName, type Person } from './model.ts'
import { check } from './rules.ts'

/**
 * Random taps on the phone. fast-check makes up who is holding it and a sequence of things they do, Playwright
 * does them, and after every one the rules in `rules.ts` are checked against the model in `model.ts`.
 *
 * `RUNS=<number>` tries that many sequences in all. The usual number takes about three minutes in CI.
 */
const USUAL_RUNS = 80
/** The most actions drawn for one sequence. Some of them will not be possible when their turn comes. */
const LONGEST = 30
/** The longest one tap or one check may take. A person would have given up by then. */
const STEP_MS = 10_000

interface Sequence {
  me: Person
  actions: Action[]
}
const sequences: fc.Arbitrary<Sequence> = fc.record({
  me: fc.constantFrom(...PEOPLE),
  /* `max`, or fast-check keeps most sequences to a handful of actions. */
  actions: fc.array(action, { minLength: 1, maxLength: LONGEST, size: 'max' }),
})

for (let lane = 1; lane <= LANES; lane += 1) {
  test(`random taps keep every rule (${lane} of ${LANES})`, async ({
    browser,
    baseURL,
    viewport,
    isMobile,
    hasTouch,
    timezoneId,
    locale,
  }, testInfo) => {
    /* One sequence, from a browser that has never seen the app. */
    const attempt: Attempt<Sequence> = async ({ me, actions }, tried) => {
      const { did, trace } = tried
      const context = await browser.newContext({
        baseURL,
        viewport,
        isMobile,
        hasTouch,
        timezoneId,
        locale,
        /* Sheets and messages arrive at once, which keeps a run short and its length steady. The flows cover the motion. */
        reducedMotion: 'reduce',
      })
      context.setDefaultTimeout(STEP_MS)
      try {
        if (trace) await context.tracing.start({ screenshots: true, snapshots: true })
        /* The same moment every time, so the same seed gives the same days. Time then passes as usual. */
        await context.clock.install({ time: START })
        await serveLive(context, 'working', START)
        const errors = watchErrors(context)
        const page = await context.newPage()
        await page.goto('/')
        await page.getByRole('button', { name: ownerName[me], exact: true }).click()
        const phone = { page, model: newModel(me) }
        await check(page, phone.model, errors)
        for (const made of actions) {
          tried.reached += 1
          if (await perform(phone, made, did)) await check(page, phone.model, errors)
        }
      } finally {
        if (trace) await context.tracing.stop({ path: trace })
        await context.close()
      }
    }
    await tryCases(testInfo, {
      name: 'Random taps on the phone',
      lane,
      runs: Math.ceil((RUNS ?? USUAL_RUNS) / LANES),
      cases: sequences,
      attempt,
      /* A failing sequence is shortened by leaving actions out. */
      parts: { of: ({ actions }) => actions, put: (made, actions) => ({ ...made, actions }) },
    })
  })
}
