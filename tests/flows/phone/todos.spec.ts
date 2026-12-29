import { expect, expectFitsPhone, openPhone, test, write } from '../flow.ts'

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
