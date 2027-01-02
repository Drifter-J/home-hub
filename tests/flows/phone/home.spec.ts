import { expect, openPhone, openPhoneWith, test } from '../flow.ts'
import { serveLive } from '../live.ts'

test('Home shows what to wear and the next trains', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)

  await step('Weather', 'How warm it is now, and what to wear for the hours ahead.', async () => {
    const weather = page.getByRole('region', { name: 'Weather' })
    await expect(weather.getByText('8°')).toBeVisible()
    await expect(weather.getByText('Coat', { exact: true })).toBeVisible()
    await expect(weather).toContainText('Dry, feels like 6° now')
  })

  await step('Trains', 'The next eastbound trains from each station, its line, and how that is running.', async () => {
    const trains = page.getByRole('region', { name: 'Trains' })
    /* Soonest first, and without the trains going the other way. */
    const eastActon = trains.getByRole('group', { name: 'East Acton' })
    await expect(eastActon.getByText('Central line')).toBeVisible()
    await expect(eastActon).toContainText('2, 9, 15 min')
    await expect(eastActon.getByText('Good service')).toBeVisible()
    const actonCentral = trains.getByRole('group', { name: 'Acton Central' })
    await expect(actonCentral.getByText('Mildmay line')).toBeVisible()
    await expect(actonCentral).toContainText('4, 19 min')
    await expect(actonCentral.getByText('Minor delays')).toBeVisible()
  })
})

test('Home opens Settings from your initial', async ({ page, step }) => {
  await openPhone(page)

  await step('Your initial', 'The round button at the top shows who is using this phone. Tap it.', async () => {
    await page.getByRole('link', { name: 'Signed in as Jay, open Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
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
    await expect(weather).toContainText('Coat')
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
    expect(text).toContain('Coat')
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
    await expect(weather).toContainText('Coat')
    await expect(trains).toContainText('2, 9, 15 min')
  })

  await step('The connection goes', 'Train times are wrong within minutes, so they go first.', async () => {
    await serveLive(context, 'down')
    await page.clock.runFor('03:00')
    await expect(trains).toHaveText('Live train times paused')
    /* A forecast changes slowly. It is still good enough to dress by. */
    await expect(weather).toContainText('Coat')
  })

  await step('Hours later', 'A forecast over three hours old is hidden too.', async () => {
    await page.clock.runFor('03:00:00')
    await expect(weather).toHaveText('Weather unavailable')
  })
})

test('Home shows what is left of today', async ({ page, step }) => {
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const date = '2027-01-14'
  const plan = (title: string, start?: number, end?: number) => ({ id: title, owner: 'both', title, date, start, end })
  const todo = (title: string, due: string) => ({ id: title, list: 'jay', title, due, createdAt: 1 })
  await openPhoneWith(page, {
    plans: [
      plan('Cinema', 1200, 1320),
      plan('Breakfast', 480, 540),
      plan('Lunch', 720, 780),
      plan('Recycling'),
      plan('Holiday'),
      plan('Yoga', 600, 660),
    ],
    todos: [todo('Water the plants', date), todo('Post the parcel', '2027-01-12')],
  })

  await step('The day', 'The title is the date. Under it, the weekday and how much of today is left.', async () => {
    await expect(page.getByRole('heading', { name: '14 January' })).toBeVisible()
    await expect(page.getByText('Thursday · 5 plans left · 2 to-dos due')).toBeVisible()
  })

  await step('Plans', 'All-day plans first, then by time. Finished ones are gone, and three are shown.', async () => {
    const plans = page.getByRole('link', { name: 'Today’s plans, open the calendar' }).getByRole('paragraph')
    await expect(plans).toHaveText(['RecyclingAll day', 'HolidayAll day', 'YogaNow', '+2 more today'])
  })

  await step('To-dos', 'The most overdue is first, and says how late it is.', async () => {
    const due = page.getByRole('region', { name: 'Due today' }).getByRole('listitem')
    await expect(due).toHaveText(['Post the parcelJay2 days late', 'Water the plantsJayToday'])
  })
})

test('Home shows the time of the next plan', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const plan = { id: 'a', owner: 'both', title: 'Lunch', date: '2027-01-14', start: 720, end: 780 }
  await openPhoneWith(page, { plans: [plan] })
  await expect(page.getByRole('link', { name: 'Today’s plans, open the calendar' })).toHaveText('TodayLunch12:00')
})

test.describe('when a line has a fault', () => {
  test.use({ live: 'suspended' })

  test('Home says why there are no trains', async ({ page }) => {
    await openPhone(page)
    const trains = page.getByRole('region', { name: 'Trains' })
    await expect(trains.getByRole('group', { name: 'East Acton' })).toContainText(
      'No service while we fix a signal failure.',
    )
    /* TfL gave no reason for this one. */
    await expect(trains.getByRole('group', { name: 'Acton Central' })).toContainText('No trains')
  })
})

test.describe('when the lines have closed for the night', () => {
  test.use({ live: 'closed' })

  test('Home doesn’t call it a fault', async ({ page }) => {
    await openPhone(page)
    const trains = page.getByRole('region', { name: 'Trains' })
    await expect(trains.getByText('No trains listed')).toHaveCount(2)
    await expect(trains.getByText('Service ended')).toHaveCount(2)
  })
})
