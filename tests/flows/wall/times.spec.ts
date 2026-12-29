import { expect, test } from '../flow.ts'
import { serveLive } from '../live.ts'

/** The Samsung on the wall is a full HD screen lying on its side. */
test.use({ viewport: { width: 1920, height: 1080 } })

/** A Thursday, between the wall's usual morning and evening times. */
const MID_MORNING = new Date('2027-01-14T10:20:00Z')

test('the wall turns itself on and off', { tag: '@tutorial' }, async ({ page, context, step }) => {
  await context.clock.install({ time: MID_MORNING })
  await serveLive(context, 'working', MID_MORNING)
  const wall = page.locator('.wall')
  const log = page.getByRole('list')

  await step('Off between times', 'Outside its on times the wall is dark.', async () => {
    await page.goto('/wall')
    await expect(page.getByRole('button', { name: 'Wake the wall' })).toBeVisible()
    await expect(wall).toBeHidden()
  })

  await step('Wake it', 'Touch the screen and it comes on for ten minutes.', async () => {
    await page.getByRole('button', { name: 'Wake the wall' }).click()
    await expect(wall).toBeVisible()
    await page.clock.fastForward('09:00')
    await expect(wall).toBeVisible()
    await page.clock.fastForward('02:00')
    await expect(wall).toBeHidden()
  })

  await step('On in the evening', 'At 17:30 it comes on by itself, turned to fill the screen.', async () => {
    /* From 10:31 to 17:30. */
    await page.clock.fastForward('06:59:00')
    await expect(wall).toBeVisible()
    await expect(page.getByRole('region', { name: 'Calendar' })).toContainText('17:30')
    const box = await wall.boundingBox()
    expect(box && [box.x, box.y, box.width, box.height].map(Math.round)).toEqual([0, 0, 1920, 1080])
  })

  await step('The test panel', 'Touch the wall while it is on to see how it has been running.', async () => {
    await page.getByRole('button', { name: 'Open or close the test panel' }).click()
    await expect(page.getByRole('heading', { name: 'Wall test' })).toBeVisible()
    for (const entry of ['Woken by touch', 'Wall on', 'Wall off', /Paused for/])
      await expect(log.getByText(entry).first()).toBeVisible()
  })

  await step('Turn the picture', 'Turn is remembered, for a screen hung the other way up.', async () => {
    await page.getByRole('button', { name: 'Turn', exact: true }).click()
    expect(await page.evaluate(() => localStorage.getItem('wall-rotation'))).toBe('270')
  })
})

test('a wall turned on its side cuts nothing off', async ({ page, context }) => {
  await context.clock.install({ time: MID_MORNING })
  await serveLive(context, 'working', MID_MORNING)
  await page.goto('/wall?on=always&rotate=90')
  await expect(page.getByRole('region', { name: 'Trains' })).toContainText('East Acton · Central')
  const spilling = await page.evaluate(() =>
    [...document.querySelectorAll('.calendar,.todos,.weather,.trains')]
      .filter((block) => block.scrollHeight > block.clientHeight + 1 || block.scrollWidth > block.clientWidth + 1)
      .map((block) => block.className),
  )
  expect(spilling).toEqual([])
})

test('a wall kept on for a test is fine at 3am', async ({ page, context }) => {
  const night = new Date('2027-01-14T03:00:00Z')
  await context.clock.install({ time: night })
  await serveLive(context, 'working', night)
  await page.goto('/wall?on=always&rotate=0')
  await expect(page.locator('.wall')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Calendar' })).toContainText('03:00')
})
