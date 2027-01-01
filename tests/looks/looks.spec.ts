import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

interface Entry {
  id: string
  type: string
  title: string
  name: string
  tags: string[]
}
/** What Storybook's preview says about the story on the page. */
interface Preview {
  __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } }
}

/* Storybook's own list, so a new story gets a picture without being added here. */
const list: { entries: Record<string, Entry> } = JSON.parse(readFileSync('dist-storybook/index.json', 'utf8'))
const stories = Object.values(list.entries).filter(({ type }) => type === 'story')

/**
 * Every picture is a phone's width unless its story is tagged as the wall's: `wall` for the whole wall at the size it
 * is drawn, `wall-part` for one of its cards at the wall's width and as tall as the card turns out.
 */
const SIZES = { wall: { width: 1080, height: 1920 }, 'wall-part': { width: 1080, height: 200 } }
const sizeFor = (tags: string[]) =>
  tags.includes('wall') ? SIZES.wall : tags.includes('wall-part') ? SIZES['wall-part'] : null

for (const { id, title, name, tags } of stories)
  test(`${title}: ${name}`, async ({ page }) => {
    const size = sizeFor(tags)
    if (size) await page.setViewportSize(size)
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
    /* A page longer than the screen is drawn on a screen as long as the page. Otherwise what is fixed to the bottom
       of the screen, such as the tab bar or a sheet, would be drawn across the middle of the picture. */
    const screen = page.viewportSize()
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    if (screen && height > screen.height) await page.setViewportSize({ width: screen.width, height })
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
