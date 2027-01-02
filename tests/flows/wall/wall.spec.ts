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

test('a busy few days still fit on the wall', async ({ page, context }) => {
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
  const todo = (title: string, extra: object = {}) => ({
    id: title,
    list: 'jay',
    title,
    createdAt: (count += 1),
    ...extra,
  })
  const saved = {
    plans: [
      plan('Breakfast', '14', 480, 540),
      plan('Yoga', '14', 600, 660),
      /* Four at once: two are drawn, and two are counted. */
      ...['Lunch', 'Dentist', 'Call', 'Parcel'].map((title) => plan(title, '14', 720, 840)),
      plan('Cinema', '15', 1140, 1260),
      plan('Brunch', '16', 660, 720),
      /* The day after the three the wall shows. */
      plan('Holiday', '17'),
      plan('Museum', '17', 660, 720),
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
  /* An hour is tall enough for a plan's name and, under it, when it starts and ends, in a narrow column too. */
  for (const [title, times] of [
    ['Yoga', '10:00 to 11:00'],
    ['Brunch', '11:00 to 12:00'],
  ] as const) {
    const [name, when] = [calendar.getByText(title, { exact: true }), calendar.getByText(times)]
    await expect(when).toBeVisible()
    const [nameBox, whenBox] = [await name.boundingBox(), await when.boundingBox()]
    expect(whenBox?.y).toBeGreaterThanOrEqual((nameBox?.y ?? Infinity) + (nameBox?.height ?? 0))
  }
  /* Today and the next two days, and no more. */
  await expect(calendar.getByText('Sat 16')).toBeVisible()
  await expect(calendar).not.toContainText(/Sun 17|Holiday|Museum/)
  expect(await spillingCards(page)).toEqual([])

  const todos = page.getByRole('region', { name: 'To-dos' })
  await expect(todos.getByText('2 days late')).toBeVisible()
  /* Five for Jay, in the order they were added. */
  await expect(todos.locator('div', { hasText: 'Jay' }).getByRole('listitem')).toHaveText([
    'Post the parcel2 days late',
    'Paint',
    'Sweep',
    'Iron',
    'Hoover',
  ])
  await expect(todos.getByText(/more$/)).toHaveCount(0)
  await expect(todos.getByText('Eggs', { exact: true })).toBeVisible()
  /* Finished today, so it stays, crossed out. */
  await expect(todos.getByText('Fix shelf')).toHaveCSS('text-decoration-line', 'line-through')
})

test('long lists share the room on the to-dos card', async ({ page, context }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  const list = (name: string, length: number) =>
    Array.from({ length }, (_, i) => ({ id: `${name}-${i}`, list: name, title: `Thing ${i + 1}`, createdAt: i }))
  const saved = { todos: [...list('mel', 1), ...list('jay', 30), ...list('shopping', 30)] }
  await page.addInitScript((data) => localStorage.setItem('hub-data-v1', data), JSON.stringify(saved))
  await page.goto('/wall?on=always&rotate=0')

  const todos = page.getByRole('region', { name: 'To-dos' })
  const shownBy = (name: string) => todos.locator('div', { hasText: name }).getByRole('listitem')
  /* Mel has one, so Jay and Groceries have the rest of the card between them, and take turns until it is full. */
  await expect(shownBy('Mel')).toHaveText(['Thing 1'])
  await expect(shownBy('Jay')).toHaveText(Array.from({ length: 12 }, (_, i) => `Thing ${i + 1}`))
  await expect(shownBy('Groceries')).toHaveText(Array.from({ length: 11 }, (_, i) => `Thing ${i + 1}`))
  await expect(todos.getByText('+18 more')).toBeVisible()
  await expect(todos.getByText('+19 more')).toBeVisible()
  expect(await spillingCards(page)).toEqual([])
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
    plan('c', 'Brunch', { date: '2027-01-16', start: 660, end: 720 }),
  ]
  await page.addInitScript((data) => localStorage.setItem('hub-data-v1', data), JSON.stringify({ plans }))

  await step('Waiting for an answer', 'A question mark after the time means someone hasn’t accepted yet.', async () => {
    await page.goto('/wall?on=always&rotate=0')
    const calendar = page.getByRole('region', { name: 'Calendar' })
    await expect(calendar).toContainText('Ramen night12:00 to 14:00?')
    await expect(calendar).toContainText('Brunch11:00 to 12:00?')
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

test('Korean on the wall is in Noto Sans KR', async ({ page, context }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  /* Google's answer, cut down to one piece of the font. A browser asks for a piece only to draw a letter that is in it. */
  const PIECE = 'https://fonts.gstatic.com/s/notosanskr/sample.woff2'
  const sheet = `@font-face { font-family: 'Noto Sans KR'; src: url(${PIECE}); unicode-range: U+AC00-D7A3 }`
  await context.route('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:*', (route) =>
    route.fulfill({ contentType: 'text/css', body: sheet }),
  )
  const asked: string[] = []
  context.on('request', (request) => asked.push(request.url()))

  const phone = await context.newPage()
  await openPhone(phone)
  await phone.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'To-dos' }).click()
  await page.goto('/wall?on=always&rotate=0')
  const todos = page.getByRole('region', { name: 'To-dos' })
  await expect(todos.getByText('Nothing to buy')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].some(({ family }) => family.includes('Noto Sans KR'))))
    .toBe(true)
  expect(asked).not.toContain(PIECE)

  await phone.getByRole('button', { name: 'Add to a list' }).click()
  const sheetOnPhone = phone.getByRole('dialog', { name: 'Add' })
  await sheetOnPhone.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Groceries' }).click()
  await write(sheetOnPhone.getByLabel('Item', { exact: true }), '귀리 우유')
  await sheetOnPhone.getByLabel('Item', { exact: true }).press('Enter')
  /* The piece never arrives here, and the words show all the same. */
  await expect(todos.getByText('귀리 우유')).toBeVisible()
  await expect.poll(() => asked).toContain(PIECE)
  /* Only the wall loads it. */
  expect(await phone.evaluate(() => [...document.fonts].some(({ family }) => family.includes('Noto')))).toBe(false)
})
