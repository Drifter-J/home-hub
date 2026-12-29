import { expect, openPhone, test } from '../flow.ts'
import { serveLive } from '../live.ts'

test('Home shows what to wear and the next trains', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)

  await step('Weather', 'What to wear today, and the forecast for the hours ahead.', async () => {
    const weather = page.getByRole('region', { name: 'Weather' })
    await expect(weather).toContainText('🧥 Coat')
    await expect(weather).toContainText('Dry, feels like 6° now')
    await expect(weather.getByText('8°')).toHaveCount(4)
  })

  await step('Trains', 'The next eastbound trains from each station, and how each line is running.', async () => {
    const trains = page.getByRole('region', { name: 'Trains' })
    /* Soonest first, and without the trains going the other way. */
    await expect(trains.getByText('East Acton')).toContainText('2, 9, 15 min')
    await expect(trains.getByText('Acton Central')).toContainText('4, 19 min')
    await expect(trains.getByText('Good service')).toBeVisible()
    await expect(trains.getByText('Minor delays')).toBeVisible()
  })
})

test('Home keeps weather and trains when you come back to it', async ({ page, step }) => {
  await openPhone(page)
  const tabs = page.getByRole('navigation', { name: 'Main' })
  const weather = page.getByRole('region', { name: 'Weather' })
  const trains = page.getByRole('region', { name: 'Trains' })
  let asked = 0
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1')) asked += 1
  })

  await step('Leave Home', 'Weather and trains have arrived. Open another screen.', async () => {
    await expect(weather).toContainText('🧥 Coat')
    await expect(trains).toContainText('2, 9, 15 min')
    asked = 0
    await tabs.getByRole('link', { name: 'More' }).click()
    await expect(weather).toBeHidden()
  })

  await step('Come back', 'They are there at once, without asking the internet again.', async () => {
    /* Read on the first frames after going back, so a "Loading" that flashed by would be caught. */
    const text = await page.evaluate(async () => {
      const frame = () => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))
      location.hash = '#/'
      await frame()
      return document.body.innerText
    })
    expect(text).toContain('🧥 Coat')
    expect(text).toContain('2, 9, 15 min')
    expect(text).not.toContain('Loading')
    expect(asked).toBe(0)
  })
})

test.describe('when weather and trains cannot be reached', () => {
  test.use({ live: 'down' })

  test('Home says so, and still opens', async ({ page, step }) => {
    await openPhone(page)

    await step('Nothing to show', 'Home says plainly that each is missing.', async () => {
      await expect(page.getByRole('region', { name: 'Weather' })).toHaveText('Weather unavailable')
      await expect(page.getByRole('region', { name: 'Trains' })).toHaveText('Live train times paused')
      await expect(page.getByText('Nothing due today')).toBeVisible()
    })
  })
})

test('Home hides weather and trains once they are out of date', async ({ page, context, step }) => {
  await page.clock.install()
  await openPhone(page)
  const weather = page.getByRole('region', { name: 'Weather' })
  const trains = page.getByRole('region', { name: 'Trains' })

  await step('Fresh', 'Both arrive while the connection is good.', async () => {
    await expect(weather).toContainText('🧥 Coat')
    await expect(trains).toContainText('2, 9, 15 min')
  })

  await step('The connection goes', 'Train times are wrong within minutes, so they go first.', async () => {
    await serveLive(context, 'down')
    await page.clock.runFor('03:00')
    await expect(trains).toHaveText('Live train times paused')
    /* A forecast changes slowly. It is still good enough to dress by. */
    await expect(weather).toContainText('🧥 Coat')
  })

  await step('Hours later', 'A forecast over three hours old is hidden too.', async () => {
    await page.clock.runFor('03:00:00')
    await expect(weather).toHaveText('Weather unavailable')
  })
})
