import { expect, openPhoneWith, swipeDown, tapBehind, test, write } from '../flow.ts'

/** A Thursday morning. */
const NOW = new Date('2027-01-14T10:20:00Z')

test('close a sheet with a swipe or a tap', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  const todos = [{ id: 'a', list: 'jay', title: 'Fix shelf', createdAt: 1 }]
  await openPhoneWith(page, { todos }, '/#/todos')
  const rows = page.getByRole('main').getByRole('listitem')
  const sheet = page.getByRole('dialog', { name: 'Details' })
  const title = sheet.getByLabel('To-do', { exact: true })
  const due = sheet.getByRole('button', { name: /^Due, / })
  const days = page.getByRole('dialog', { name: 'Due' })
  const open = () => page.getByRole('button', { name: 'Fix shelf', exact: true }).click()

  await step('Swipe it down', 'Swipe a sheet down to close it. What you typed is forgotten.', async () => {
    await open()
    await write(title, 'Paint')
    await swipeDown(sheet.getByRole('heading', { name: 'Details' }))
    await expect(sheet).toBeHidden()
    await expect(rows).toHaveText(['Fix shelf'])
  })

  await step('Or tap behind it', 'Tap the dimmed screen behind a sheet, and it closes the same way.', async () => {
    await open()
    await expect(title).toHaveValue('Fix shelf')
    await write(title, 'Paint')
    await tapBehind(page)
    await expect(sheet).toBeHidden()
    await expect(rows).toHaveText(['Fix shelf'])
  })

  await step(
    'Only a little',
    'Let go after a short swipe, and the sheet springs back with everything in it.',
    async () => {
      await open()
      await write(title, 'Paint')
      await swipeDown(sheet.getByRole('heading', { name: 'Details' }), 60)
      await expect(sheet.getByRole('button', { name: 'Save' })).toBeInViewport({ ratio: 1 })
      await expect(title).toHaveValue('Paint')
    },
  )

  await step(
    'One at a time',
    'With one sheet over another, only the top one closes, and nothing is picked.',
    async () => {
      await due.click()
      /* From a day, which is not picked by a swipe that starts on it. */
      await swipeDown(days.getByRole('button', { name: 'Friday 1 January' }))
      await expect(days).toBeHidden()
      await expect(due).toHaveText('No date')
      await due.click()
      await tapBehind(page)
      await expect(days).toBeHidden()
      await expect(due).toHaveText('No date')
      await expect(title).toHaveValue('Paint')
    },
  )
})

test('a swipe in a sheet that does something else', async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  /* A small phone, so the longest sheet has to scroll. */
  await page.setViewportSize({ width: 390, height: 600 })
  await openPhoneWith(page, {}, '/#/money')
  const expense = page.getByRole('dialog', { name: 'Add expense' })
  const heading = expense.getByRole('heading', { name: 'Add expense' })
  const name = expense.getByLabel('What for', { exact: true })
  const category = expense.getByRole('combobox', { name: 'Category' })

  await step('A long sheet', 'It scrolls back up first, and closes once it is at its top.', async () => {
    await page.getByRole('button', { name: 'Add expense' }).click()
    await write(name, 'Groceries')
    await expense.getByRole('button', { name: 'Save' }).scrollIntoViewIfNeeded()
    await expect(heading).not.toBeInViewport()
    await swipeDown(expense.getByRole('group', { name: 'Split' }))
    await expect(heading).toBeInViewport()
    await expect(name).toHaveValue('Groceries')
  })

  await step('An open list', 'A tap beside a list of choices closes the list and leaves the sheet.', async () => {
    await category.click()
    await expect(page.getByRole('listbox')).toBeVisible()
    await tapBehind(page)
    await expect(page.getByRole('listbox')).toBeHidden()
    await expect(name).toHaveValue('Groceries')
  })

  await step('Opened again', 'Nothing typed before is there, however soon you open it.', async () => {
    await tapBehind(page)
    await page.getByRole('button', { name: 'Add expense' }).click()
    await expect(name).toHaveValue('')
    await swipeDown(expense.getByText('What for', { exact: true }))
    await expect(expense).toBeHidden()
  })

  await step('The time wheels', 'A swipe turns them, and never closes the sheet, even at the first hour.', async () => {
    await page.goto('/#/more')
    await page
      .getByRole('button', { name: /^From, / })
      .first()
      .click()
    const time = page.getByRole('dialog', { name: 'From' })
    const hours = time.getByRole('radiogroup', { name: 'Hour' })
    await hours.getByRole('radio', { name: '07' }).focus()
    await swipeDown(hours)
    await expect(hours.getByRole('radio', { name: '07' })).not.toBeChecked()
    await swipeDown(hours)
    await swipeDown(hours)
    await expect(hours.getByRole('radio', { name: '00' })).toBeChecked()
    await swipeDown(hours)
    await expect(hours.getByRole('radio', { name: '00' })).toBeChecked()
    await swipeDown(time.getByRole('heading', { name: 'From' }))
    await expect(time).toBeHidden()
    await expect(page.getByRole('button', { name: /^From, / }).first()).toHaveText('07:30')
  })
})
