import { expect, openPhone, pickDate, spillingCards, test, write } from '../flow.ts'
import { serveLive } from '../live.ts'

/** A Thursday morning, so the day's plans and to-dos are the same on every run. */
const NOW = new Date('2027-01-14T10:20:00Z')

test('the wall shows what the phones add, but never Money', { tag: '@tutorial' }, async ({ page, context, step }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  const wall = page.locator('.wall')
  const todos = page.getByRole('region', { name: 'To-dos' })
  const calendar = page.getByRole('region', { name: 'Calendar' })

  const phone = await context.newPage()
  await phone.setViewportSize({ width: 390, height: 844 })
  const tabs = phone.getByRole('navigation', { name: 'Main' })
  const save = phone.getByRole('button', { name: 'Save' })
  const addTodo = async (list: 'Groceries' | 'Mel' | 'Jay', title: string, due?: string) => {
    await tabs.getByRole('link', { name: 'To-dos' }).click()
    await phone.getByRole('button', { name: 'Add to a list' }).click()
    const sheet = phone.getByRole('dialog', { name: 'Add' })
    await sheet.getByRole('group', { name: 'List' }).getByRole('button', { name: list }).click()
    const field = sheet.getByLabel(list === 'Groceries' ? 'Item' : 'To-do', { exact: true })
    await write(field, title)
    if (due) await pickDate(sheet.getByRole('button', { name: /^Due, / }), due)
    await field.press('Enter')
    /* The sheet stays open after a Groceries item, ready for the next one. */
    if (list === 'Groceries') await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toBeHidden()
  }

  await step('The wall', 'The wall shows the day at a glance. Nobody types on it.', async () => {
    await page.goto('/wall?on=always&rotate=0')
    await expect(wall.getByText('Thursday 14 January')).toBeVisible()
    await expect(page.getByRole('time')).toHaveText('10:20')
    await expect(calendar.getByRole('img', { name: 'Now, 10:20' })).toBeVisible()
    await expect(todos.getByText('Nothing to do')).toHaveCount(2)
    await expect(todos.getByText('Nothing to buy')).toBeVisible()
  })

  await step('Weather and trains', 'What to wear, and the next trains from each station.', async () => {
    const weather = page.getByRole('region', { name: 'Weather' })
    await expect(weather).toContainText('8°')
    await expect(weather).toContainText('Coat')
    await expect(weather).not.toContainText('Weather unavailable')
    const trains = page.getByRole('region', { name: 'Trains' })
    await expect(trains).toContainText('East Acton · Central')
    await expect(trains).toContainText('Minor delays')
    await expect(trains).not.toContainText('Live train times paused')
    /* Cards that do the same job are the same height. */
    for (const card of [weather, trains]) expect((await card.boundingBox())?.height).toBe(200)
  })

  await step('To-dos arrive', 'A to-do added on a phone shows on the wall by itself.', async () => {
    await openPhone(phone)
    await addTodo('Jay', 'Clean the bathroom', '2027-01-14')
    await addTodo('Mel', 'Fix shelf')
    for (const item of ['Oat milk', 'Eggs', 'Rice']) await addTodo('Groceries', item)
    await expect(todos).toContainText('Clean the bathroom')
    await expect(todos).toContainText('Fix shelf')
    await expect(todos).toContainText('Oat milk')
  })

  await step('Plans arrive', 'So do plans, timed or all day.', async () => {
    await tabs.getByRole('link', { name: 'Calendar' }).click()
    await phone.getByRole('button', { name: 'Add a plan', exact: true }).click()
    await write(phone.getByLabel('Plan', { exact: true }), 'Ramen night')
    await phone.getByRole('group', { name: 'Who' }).getByRole('button', { name: 'Both' }).click()
    await save.click()
    await phone.getByRole('button', { name: 'Add a plan', exact: true }).click()
    await write(phone.getByLabel('Plan', { exact: true }), 'Recycling')
    await phone.getByRole('switch', { name: 'All day' }).click()
    await save.click()
    await expect(calendar).toContainText('Ramen night')
    await expect(calendar).toContainText('Recycling')
  })

  await step('Money stays private', 'Money is only ever on the phones. The wall never shows it.', async () => {
    await tabs.getByRole('link', { name: 'Money' }).click()
    for (const [title, cost] of [
      ['Weekly shop', '38.40'],
      ['Dinner at Dishoom', '52'],
    ] as const) {
      await phone.getByRole('button', { name: 'Add expense' }).click()
      await write(phone.getByLabel('What for', { exact: true }), title)
      await write(phone.getByLabel('Cost in pounds', { exact: true }), cost)
      await save.click()
    }
    await expect(phone.getByRole('main')).toContainText('£45.20')
    /* One more to-do, so the wall is known to have heard from the phone after the money went in. */
    await addTodo('Mel', 'Water the plants')
    await expect(todos).toContainText('Water the plants')
    await expect(wall).not.toContainText(/£|Weekly shop|Dishoom|45\.20/)
  })

  await step('Switched off and on', 'After a restart the wall shows the same, with nothing cut off.', async () => {
    await page.reload()
    await expect(todos).toContainText('Clean the bathroom')
    await expect(calendar).toContainText('Ramen night')
    await expect(wall).not.toContainText(/£|Weekly shop|Dishoom|45\.20/)
    expect(await spillingCards(page)).toEqual([])
  })
})

test('a busy week still fits on the wall', async ({ page, context }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  let count = 0
  const plan = (title: string, date: string, start?: number, end?: number) => ({
    id: `${(count += 1)}`,
    owner: 'both',
    title,
    date: `2027-01-${date}`,
    start,
    end,
  })
  const todo = (title: string, extra: object = {}) => ({ id: title, list: 'jay', title, createdAt: 1, ...extra })
  const saved = {
    plans: [
      plan('Breakfast', '14', 480, 540),
      plan('Yoga', '14', 600, 660),
      /* Four at once: two are drawn, and two are counted. */
      ...['Lunch', 'Dentist', 'Call', 'Parcel'].map((title) => plan(title, '14', 720, 840)),
      plan('Cinema', '15', 1140, 1260),
      plan('Holiday', '17'),
      ...['Run', 'Brunch', 'Museum', 'Dinner'].map((title, i) => plan(title, '17', 540 + i * 120, 600 + i * 120)),
    ],
    todos: [
      todo('Post the parcel', { due: '2027-01-12' }),
      todo('Fix shelf', { list: 'mel', doneAt: NOW.getTime() - 60_000 }),
      ...['Paint', 'Sweep', 'Iron', 'Hoover'].map((title) => todo(title)),
      todo('Eggs', { list: 'shopping' }),
    ],
  }
  await page.addInitScript((data) => localStorage.setItem('hub-data-v1', data), JSON.stringify(saved))
  await page.goto('/wall?on=always&rotate=0')

  const calendar = page.getByRole('region', { name: 'Calendar' })
  await expect(calendar.getByText('+2', { exact: true })).toBeVisible()
  /* Five plans on Sunday: three are listed, all-day ones first. */
  const sunday = calendar.locator('div', { has: page.getByRole('heading', { name: 'Sun 17' }) }).last()
  await expect(sunday).toHaveText('Sun 17HolidayAll dayRun09:00Brunch11:00+2 more')

  const todos = page.getByRole('region', { name: 'To-dos' })
  await expect(todos.getByText('2 days late')).toBeVisible()
  /* Five for Jay: three are listed. */
  await expect(todos.getByText('+2 more')).toBeVisible()
  await expect(todos.getByText('Eggs', { exact: true })).toBeVisible()
  /* Finished today, so it stays, crossed out. */
  await expect(todos.getByText('Fix shelf')).toHaveCSS('text-decoration-line', 'line-through')
})

test('the dotted scenes play through 2027, or stand still for someone who asked for less movement', async ({
  page,
  context,
}) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  const scenes = page.getByRole('img', { name: 'Mel, Jay and a goat, made of dots' })
  const picture = () => scenes.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL())

  await page.goto('/wall?on=always&rotate=0')
  await expect(scenes).toBeVisible()

  /*
   * A minute, long enough for several scenes. Some begin or end with nobody there, so any two pictures can both be of
   * empty ground. It is never empty for as long as five seconds, so a dozen can't all be.
   */
  const seen = new Set<string>()
  for (let i = 0; i < 12; i++) {
    await page.clock.runFor(5000)
    seen.add(await picture())
  }
  expect(seen.size).toBeGreaterThan(1)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(scenes).toBeVisible()
  const still = await picture()
  await page.clock.runFor(5000)
  expect(await picture()).toBe(still)

  /* The Year of the Goat ends, and the calendar has its room back. */
  await page.clock.setSystemTime(new Date('2028-01-01T10:20:00Z'))
  await page.reload()
  await expect(page.getByText('Saturday 1 January')).toBeVisible()
  await expect(scenes).toBeHidden()
})

test('the wall marks a plan nobody has accepted yet', async ({ page, context, step }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  const plan = (id: string, title: string, rest: object) => ({ id, title, owner: 'both', tentative: true, ...rest })
  const plans = [
    plan('a', 'Ramen night', { date: '2027-01-14', start: 720, end: 840 }),
    plan('b', 'Trip', { date: '2027-01-14' }),
    plan('c', 'Brunch', { date: '2027-01-17', start: 660, end: 720 }),
  ]
  await page.addInitScript((data) => localStorage.setItem('hub-data-v1', data), JSON.stringify({ plans }))

  await step('Waiting for an answer', 'A question mark after the time means someone hasn’t accepted yet.', async () => {
    await page.goto('/wall?on=always&rotate=0')
    const calendar = page.getByRole('region', { name: 'Calendar' })
    await expect(calendar).toContainText('Ramen night12:00 to 14:00?')
    await expect(calendar).toContainText('Brunch11:00?')
    await expect(calendar.getByText('Trip')).toHaveCSS('border-style', 'dashed')
  })
})

test('a to-do that is in the calendar says what the calendar says', async ({ page, context }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  /* They share an id. The plan was moved and renamed after the to-do was saved. */
  const saved = {
    todos: [{ id: 'a', list: 'jay', title: 'Collect the parcel', due: '2027-01-12', createdAt: 1 }],
    plans: [{ id: 'a', owner: 'jay', title: 'Collect both parcels', date: '2027-01-15', start: 600, end: 660 }],
  }
  await page.addInitScript((data) => localStorage.setItem('hub-data-v1', data), JSON.stringify(saved))
  await page.goto('/wall?on=always&rotate=0')
  await expect(page.getByRole('region', { name: 'To-dos' }).getByRole('listitem')).toHaveText([
    'Collect both parcelsTomorrow',
  ])
})
