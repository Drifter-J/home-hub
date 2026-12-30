import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

interface Entry {
  id: string
  type: string
  title: string
  name: string
}
/** What Storybook's preview says about the story on the page. */
interface Preview {
  __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } }
}

/* Storybook's own list, so a new story gets a picture without being added here. */
const list: { entries: Record<string, Entry> } = JSON.parse(readFileSync('dist-storybook/index.json', 'utf8'))
const stories = Object.values(list.entries).filter(({ type }) => type === 'story')

for (const { id, title, name } of stories)
  test(`${title}: ${name}`, async ({ page }) => {
    /* The day the pictures are set in, so the date picker's "today" stays put. */
    await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'))
    await page.goto(`/iframe.html?id=${id}&viewMode=story`)
    /* Once anything the story does, such as opening a sheet, is done too. */
    await page.waitForFunction(() => {
      const phase = (window as Preview).__STORYBOOK_PREVIEW__?.currentRender?.phase
      return phase === 'finished' || phase === 'errored' || phase === 'aborted'
    })
    await expect(page.locator('body')).toHaveClass(/sb-show-main/)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot(`${id}.png`, { fullPage: true })
  })

test('every picture has a story', () => {
  const folder = path.dirname(test.info().snapshotPath('any.png', { kind: 'screenshot' }))
  const pictures = existsSync(folder) ? readdirSync(folder) : []
  const known = new Set(stories.map(({ id }) => `${id}.png`))
  expect(pictures.filter((picture) => picture.endsWith('.png') && !known.has(picture))).toEqual([])
})

/* With them, Cloudflare serves a Storybook whose stories are all blank. The server used here ignores that file. */
test('the app’s own headers stay out of Storybook', () => {
  expect(existsSync('dist-storybook/_headers')).toBe(false)
})

/* The pictures are taken with Reduce Motion on, which holds the numbers still, so they can't show this. */
test('a number on the time wheel grows as it nears the middle', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/iframe.html?id=time-picker--single-open&viewMode=story')
  const hours = page.getByRole('radiogroup', { name: 'Hour' })
  /* 16 is one row below the chosen 15. */
  const next = hours.getByText('16', { exact: true })
  const scale = () => next.evaluate((number) => Number(getComputedStyle(number).scale))
  await expect.poll(scale).toBeCloseTo(0.706, 1)
  await hours.evaluate((wheel) => {
    wheel.style.scrollSnapType = 'none'
    wheel.scrollBy({ top: 24, behavior: 'instant' })
  })
  await expect.poll(scale).toBeCloseTo(0.853, 1)
  expect(await scale()).toBeGreaterThan(0.8)
  expect(await scale()).toBeLessThan(0.9)
})
