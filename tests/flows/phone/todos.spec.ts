import {
  expect,
  expectFitsPhone,
  isoToday,
  openPhone,
  openPhoneWith,
  pickDate,
  swipeLeft,
  test,
  write,
} from '../flow.ts'

test('keep to-dos and a shopping list', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const tabs = page.getByRole('navigation', { name: 'Main' })
  const list = (name: string) => page.getByRole('region', { name, exact: true })
  const add = page.getByRole('button', { name: 'Add to a list' })
  const sheet = page.getByRole('dialog', { name: 'Add' })
  const lists = sheet.getByRole('group', { name: 'List' })
  const todo = sheet.getByLabel('To-do', { exact: true })
  const summary = (text: string) => page.getByText(text, { exact: true })

  await step(
    'Add a to-do',
    'Tap + to add. It starts on your own list. Give it a name and, if you like, a day.',
    async () => {
      await tabs.getByRole('link', { name: 'To-dos' }).click()
      await expect(summary('Nothing to do or buy')).toBeVisible()
      await add.click()
      await expect(lists.getByRole('button', { name: 'Jay' })).toHaveAttribute('aria-pressed', 'true')
      await expect(sheet.getByRole('button', { name: 'Add to-do' })).toBeDisabled()
      await write(todo, 'Fix shelf')
      await sheet.getByRole('button', { name: 'Add to-do' }).click()
      await add.click()
      await write(todo, 'Clean the bathroom')
      await pickDate(sheet.getByRole('button', { name: /^Due, / }), isoToday())
      await todo.press('Enter')

      /* The one with a date comes first. */
      await expect(list('Jay').getByRole('listitem')).toHaveText(['Clean the bathroomToday', 'Fix shelf'])
      await expect(summary('2 to do · 1 due today')).toBeVisible()
    },
  )

  await step('Groceries', 'Choose Groceries to add items. The sheet stays open, so you can add several.', async () => {
    await add.click()
    await lists.getByRole('button', { name: 'Groceries' }).click()
    await expect(sheet.getByRole('button', { name: /^Due, / })).toBeHidden()
    const item = sheet.getByLabel('Item', { exact: true })
    for (const name of ['Oat milk', 'Eggs', 'Rice']) {
      await write(item, name)
      await sheet.getByRole('button', { name: 'Add item' }).click()
    }
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(list('Groceries').getByRole('listitem')).toHaveText(['Oat milk', 'Eggs', 'Rice'])
    await expect(summary('3 to buy · 2 to do · 1 due today')).toBeVisible()
  })

  await step('One page', 'Groceries comes first, then a list each. Each one counts what is left on it.', async () => {
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Groceries · 3',
      'Mel · 0',
      'Jay · 2',
    ])
    await expect(list('Mel')).toContainText('Nothing to do')
    await expectFitsPhone(page)
  })

  await step('Tick off and undo', 'Tap the circle to tick a to-do off. Undo brings it back.', async () => {
    const done = page.getByRole('region', { name: 'Done today · 1' })
    await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
    await expect(done.getByRole('button', { name: 'Untick Fix shelf' })).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('button', { name: 'Tick off Fix shelf' })).toBeVisible()
    await expect(done).toBeHidden()
  })

  await step('Hand one over', 'Tap a to-do to change it, or move it to another list.', async () => {
    await page.getByRole('button', { name: 'Fix shelf', exact: true }).click()
    await page.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Mel' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(list('Mel').getByRole('listitem')).toHaveText(['Fix shelf'])
    await expect(list('Jay').getByRole('listitem')).toHaveCount(1)
    await expectFitsPhone(page)
  })

  await step('Home', 'What is due today also shows on Home.', async () => {
    await tabs.getByRole('link', { name: 'Home' }).click()
    await expect(page.getByRole('region', { name: 'Due today' })).toContainText('Clean the bathroom')
  })
})

/** A Thursday morning. */
const THURSDAY = new Date('2027-01-14T10:20:00Z')

test('tick off what is due', async ({ page, step }) => {
  await page.clock.install({ time: THURSDAY })
  const todo = (title: string, due: string) => ({ id: title, list: 'jay', title, due, createdAt: 1 })
  const todos = [todo('Fix shelf', '2027-01-14'), todo('Post the parcel', '2027-01-13'), todo('Paint', '2027-01-20')]
  await openPhoneWith(page, { todos }, '/#/todos')
  const list = (name: string) => page.getByRole('region', { name, exact: true }).getByRole('listitem')

  await step('Late first', 'Each list starts with what is late, then what is due soonest.', async () => {
    await expect(page.getByText('3 to do · 2 due today', { exact: true })).toBeVisible()
    await expect(list('Jay')).toHaveText(['Post the parcel1 day late', 'Fix shelfToday', 'PaintWed 20 Jan'])
  })

  await step('Tick them off', 'The message with Undo goes away by itself.', async () => {
    await page.getByRole('button', { name: 'Tick off Post the parcel' }).click()
    await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
    await expect(page.getByText('1 to do', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    await page.clock.runFor(5000)
    await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden()
  })

  await step(
    'Untick',
    'What was finished today is at the bottom with its list’s name, and can be unticked.',
    async () => {
      const done = page.getByRole('region', { name: 'Done today · 2' })
      await expect(done.getByRole('listitem')).toHaveText(['Fix shelfJay', 'Post the parcelJay'])
      await page.getByRole('button', { name: 'Untick Fix shelf' }).click()
      await expect(page.getByRole('button', { name: 'Tick off Fix shelf' })).toBeVisible()
      /* A finished one still opens, to change or delete it. */
      await page.getByRole('button', { name: /^Post the parcel/ }).click()
      await page.getByRole('dialog', { name: 'Details' }).getByRole('button', { name: 'Close' }).click()
    },
  )

  await step(
    'Add straight after',
    'Open a sheet while the message shows and it moves above the sheet, clear of every field. Undo still works there.',
    async () => {
      const sheet = page.getByRole('dialog', { name: 'Add' })
      await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
      await page.getByRole('button', { name: 'Add to a list' }).click()
      /* The day is the field the message used to lie over: a tap there must open the days, not take the tick back. */
      await pickDate(sheet.getByRole('button', { name: /^Due, / }), '2027-01-15')
      await write(sheet.getByLabel('To-do', { exact: true }), 'Water the plants')
      /* Still ticked off, behind the sheet, where a screen reader doesn't look while the sheet is open. */
      await expect(page.getByRole('button', { name: 'Untick Fix shelf', includeHidden: true })).toBeAttached()
      await page.getByRole('button', { name: 'Undo' }).click()
      /* Taking the tick back leaves the sheet, and what was typed in it, alone. */
      await sheet.getByRole('button', { name: 'Add to-do' }).click()
      await expect(list('Jay')).toHaveText(['Fix shelfToday', 'Water the plantsTomorrow', 'PaintWed 20 Jan'])
    },
  )

  await step('Onto the Groceries list', 'Moved to Groceries it becomes an item, and loses its day.', async () => {
    await page.getByRole('button', { name: /^Paint/ }).click()
    await page.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Groceries' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(list('Groceries')).toHaveText(['Paint'])
  })
})

test('change or delete a to-do', async ({ page, step }) => {
  await page.clock.setFixedTime(THURSDAY)
  const todos = [{ id: 'a', list: 'jay', title: 'Fix shelf', due: '2027-01-14', createdAt: 1 }]
  await openPhoneWith(page, { todos }, '/#/todos')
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
    await expect(rows).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveCount(1)
  })
})

test('swipe a to-do to delete it', { tag: '@tutorial' }, async ({ page, step }) => {
  const todos = [
    { id: 'a', list: 'jay', title: 'Fix shelf', createdAt: 1 },
    { id: 'b', list: 'shopping', title: 'Eggs', createdAt: 1 },
  ]
  await openPhoneWith(page, { todos }, '/#/todos')
  const rows = page.getByRole('main').getByRole('listitem')
  const remove = page.getByRole('button', { name: 'Delete Eggs' })

  await step('Swipe left', 'Swipe anything on a list to the left to find its delete button.', async () => {
    await expect(remove).not.toBeInViewport()
    await swipeLeft(rows.filter({ hasText: 'Eggs' }))
    await expect(remove).toBeInViewport({ ratio: 1 })
    await expectFitsPhone(page)
  })

  await step('Delete it', 'Tap it and it goes. Undo brings it back.', async () => {
    await remove.click()
    await expect(rows).toHaveText(['Fix shelf'])
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveText(['Eggs', 'Fix shelf'])
  })
})
