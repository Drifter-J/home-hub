import { test } from '@playwright/test'
import { LANES, RUNS, tryCases, type Attempt } from '../fuzz.ts'
import { household, inWords, type Household } from './households.ts'
import { openWall, quoteAsks, untilAfterMidnight } from './open.ts'
import { check, phoneCodeCanBeTold } from './rules.ts'

/**
 * Made-up households on the wall. fast-check makes up what a home has saved, what the weather, the trains and
 * the quote's server give, and what the clock says. Playwright draws the wall for each, and the rules in
 * `rules.ts` are checked: when it is first drawn, and again just after the next midnight.
 *
 * `RUNS=<number>` draws that many households in all. The usual number adds about a minute in CI.
 */
const USUAL_RUNS = 100
/** The longest the wall may take over any one thing. */
const STEP_MS = 10_000

const WORDING = {
  smallest: 'The smallest household',
  nothing: '(nothing: it failed before the household was made)',
  wrong: 'What went wrong:',
}

for (let lane = 1; lane <= LANES; lane += 1) {
  test(`the wall keeps every rule for a made-up household (${lane} of ${LANES})`, async ({
    browser,
    baseURL,
    viewport,
    timezoneId,
    locale,
  }, testInfo) => {
    const { accountURL } = testInfo.project.metadata as { accountURL?: string }
    if (!baseURL || !accountURL) throw new Error('The config gives no address for the app')
    const builds = { device: baseURL, account: accountURL }
    const fresh = () =>
      browser.newContext({
        viewport,
        timezoneId,
        locale,
        /* The dotted scenes stand still, so the same household is the same picture every time. The flows cover the motion. */
        reducedMotion: 'reduce',
      })

    if (lane === 1) {
      const context = await fresh()
      await phoneCodeCanBeTold(await context.newPage(), baseURL)
      await context.close()
    }

    /* One household, on a wall that has never been opened before. */
    const attempt: Attempt<Household> = async (home, tried) => {
      tried.did.push(...inWords(home))
      const context = await fresh()
      context.setDefaultTimeout(STEP_MS)
      try {
        if (tried.trace) await context.tracing.start({ screenshots: true, snapshots: true })
        const wall = await openWall(context, home, builds)
        try {
          const asks = quoteAsks(wall, home.now.getTime())
          await check(wall, asks > 0 && home.quote.gives === 'a quote' ? home.quote.reply : null)
          await untilAfterMidnight(wall)
          /* Yesterday's quote is never shown, and in the first minute of a day no new one has been asked for. */
          await check(wall, null)
        } finally {
          if (tried.trace)
            await wall.page.screenshot({ path: tried.trace.replace(/[^/]+$/, 'wall.png') }).catch(() => {})
        }
      } finally {
        if (tried.trace) await context.tracing.stop({ path: tried.trace })
        await context.close()
      }
    }
    await tryCases(testInfo, {
      name: 'A made-up household on the wall',
      lane,
      runs: Math.ceil((RUNS ?? USUAL_RUNS) / LANES),
      cases: household,
      attempt,
      wording: WORDING,
    })
  })
}
