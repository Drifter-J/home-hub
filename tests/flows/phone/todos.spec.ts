import { expect, expectFitsPhone, openPhone, openPhoneWith, pickDate, test, write } from '../flow.ts'

test('keep to-dos and a shopping list', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const tabs = page.getByRole('navigation', { name: 'Main' })
  const rows = page.getByRole('main').getByRole('listitem')
  const newTodo = page.getByRole('textbox', { name: 'New to-do' })

  await step('Add to-dos', 'Open your list, type a to-do, pick a day and press Enter.', async () => {
    await tabs.getByRole('link', { name: 'To-dos' }).click()
    await page.getByRole('link', { name: /^Jaye/ }).click()
    await write(newTodo, 'Clean the bathroom')
    await page.getByRole('button', { name: 'Today' }).click()
    await newTodo.press('Enter')
    await write(newTodo, 'Fix shelf')
    await page.getByRole('button', { name: 'No date' }).click()
    await newTodo.press('Enter')

    /* The one with a date comes first. */
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('Clean the bathroom')
    await expect(rows.nth(0)).toContainText('Today')
    await expect(rows.nth(1)).toHaveText('Fix shelf')
  })

  await step('Shopping', 'The shopping list is shared. Type an item and press Enter.', async () => {
    await page.getByRole('link', { name: 'Lists' }).click()
    await page
      .getByRole('link', { name: /^Shopping/ })
      .last()
      .click()
    const item = page.getByRole('textbox', { name: 'Add an item' })
    for (const name of ['Oat milk', 'Eggs', 'Rice']) {
      await write(item, name)
      await item.press('Enter')
    }
    await expect(rows).toHaveCount(3)
  })

  await step('Lists', 'The lists page counts what is left on each.', async () => {
    await page.getByRole('link', { name: 'Lists' }).click()
    await expect(page.getByRole('link', { name: '1 Today' })).toBeVisible()
    await expect(page.getByRole('link', { name: '3 Shopping' })).toBeVisible()
    await expect(rows).toHaveText(['Meldee0 ›', 'Jaye2 ›', 'Both0 ›', 'Shopping3 ›'])
  })

  await step('Tick off and undo', 'Tap the circle to tick a to-do off. Undo brings it back.', async () => {
    await page.getByRole('link', { name: /^Jaye/ }).click()
    await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
    await expect(page.getByRole('button', { name: 'Untick Fix shelf' })).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('button', { name: 'Tick off Fix shelf' })).toBeVisible()
  })

  await step('Hand one over', 'Tap a to-do to change it, or move it to someone else’s list.', async () => {
    await page.getByRole('button', { name: 'Fix shelf', exact: true }).click()
    await page.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Meldee' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(rows).toHaveCount(1)
    await expectFitsPhone(page)
  })

  await step('Home', 'What is due today also shows on Home.', async () => {
    await tabs.getByRole('link', { name: 'Home' }).click()
    await expect(page.getByRole('region', { name: 'Due today' })).toContainText('Clean the bathroom')
  })
})

/** A Thursday morning. */
const THURSDAY = new Date('2027-01-14T10:20:00Z')
const SUNDAY = new Date('2027-01-17T10:20:00Z')

test('see what is due today', async ({ page, step }) => {
  await page.clock.install({ time: THURSDAY })
  const todo = (title: string, due: string) => ({ id: title, list: 'jaye', title, due, createdAt: 1 })
  const todos = [todo('Fix shelf', '2027-01-14'), todo('Post the parcel', '2027-01-13'), todo('Paint', '2027-01-20')]
  await openPhoneWith(page, { todos }, '/#/todos')
  const rows = page.getByRole('main').getByRole('listitem')

  await step('Today', 'Everything due today or late, from every list, the latest first.', async () => {
    await page.getByRole('link', { name: '2 Today' }).click()
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
    await expect(rows).toHaveText(['Post the parcel1 day lateJaye', 'Fix shelfTodayJaye'])
  })

  await step('Tick them off', 'The message with Undo goes away by itself.', async () => {
    await page.getByRole('button', { name: 'Tick off Post the parcel' }).click()
    await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
    await expect(page.getByText('Nothing due today.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    await page.clock.runFor(5000)
    await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden()
  })

  await step('Untick', 'What was finished today stays on its own list, and can be unticked.', async () => {
    await page.goto('/#/todos/jaye')
    await page.getByRole('button', { name: 'Untick Fix shelf' }).click()
    await expect(page.getByRole('button', { name: 'Tick off Fix shelf' })).toBeVisible()
  })
})

test('change or delete a to-do', async ({ page, step }) => {
  await page.clock.setFixedTime(THURSDAY)
  const todos = [{ id: 'a', list: 'jaye', title: 'Fix shelf', due: '2027-01-14', createdAt: 1 }]
  await openPhoneWith(page, { todos }, '/#/todos/jaye')
  const rows = page.getByRole('main').getByRole('listitem')
  const title = page.getByLabel('To-do', { exact: true })
  const save = page.getByRole('button', { name: 'Save' })
  const due = page.getByRole('button', { name: /^Due, / })

  await step('Change it', 'Tap it to give it another name or day.', async () => {
    await page.getByRole('button', { name: /^Fix shelf/ }).click()
    await write(title, 'Fix both shelves')
    await pickDate(due, '2027-01-15')
    await save.click()
    await expect(rows).toHaveText(['Fix both shelvesTomorrow'])
  })

  await step('No name, no date', 'Without a date it is due any time. A to-do always keeps a name.', async () => {
    await page.getByRole('button', { name: /^Fix both/ }).click()
    await title.fill(' ')
    await due.click()
    await page.getByRole('dialog', { name: 'Due' }).getByRole('button', { name: 'No date' }).click()
    await expect(due).toHaveText('No date')
    await save.click()
    await expect(rows).toHaveText(['Fix both shelves'])
  })

  await step('Changed your mind', 'Tap the cross to close the sheet. Nothing changes.', async () => {
    await page.getByRole('button', { name: /^Fix both/ }).click()
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(title).toBeHidden()
    await expect(rows).toHaveCount(1)
  })

  await step('Delete it', 'Undo brings it back.', async () => {
    await page.getByRole('button', { name: /^Fix both/ }).click()
    await page.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText('Nothing to do.')).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveCount(1)
  })
})

for (const [day, now, tomorrow, weekend] of [
  ['a Thursday', THURSDAY, 'Friday 15 January', 'Saturday 16 January'],
  /* It already is the weekend, so that means today. */
  ['a Sunday', SUNDAY, 'Monday 18 January', 'Sunday 17 January'],
] as const)
  test(`pick a day with one tap on ${day}`, async ({ page }) => {
    await page.clock.setFixedTime(now)
    await openPhoneWith(page, {}, '/#/todos/jaye')
    const field = page.getByRole('textbox', { name: 'New to-do' })
    for (const [choice, date] of [
      ['Tomorrow', tomorrow],
      ['Weekend', weekend],
    ] as const) {
      await page.getByRole('button', { name: choice, exact: true }).click()
      await write(field, `By ${choice}`)
      await field.press('Enter')
      await page.getByRole('button', { name: new RegExp(`^By ${choice}`) }).click()
      await expect(page.getByRole('button', { name: /^Due, / })).toContainText(date)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: /^Due, / })).toBeHidden()
    }
  })
