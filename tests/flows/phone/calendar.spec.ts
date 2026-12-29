import { expect, expectFitsPhone, openPhone, test, write } from '../flow.ts'

test('add plans to the calendar', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const addPlan = page.getByRole('button', { name: 'Add a plan', exact: true })
  const allDay = page.getByRole('switch', { name: 'All day' })
  const save = page.getByRole('button', { name: 'Save' })

  await step('Add a plan', 'Name it and say whose it is. A new plan today starts at the next hour.', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Calendar' }).click()
    await addPlan.click()
    await write(page.getByLabel('Plan', { exact: true }), 'Ramen night')
    await page.getByRole('group', { name: 'Who' }).getByRole('button', { name: 'Both' }).click()
    await save.click()
    /* It is drawn on the day, with its start time. */
    await expect(page.getByRole('button', { name: /^Ramen night\s*\d\d:00$/ })).toBeVisible()
  })

  await step('An all-day plan', 'Turn on All day for a plan with no time.', async () => {
    await addPlan.click()
    await expect(allDay).toHaveAttribute('aria-checked', 'false')
    await write(page.getByLabel('Plan', { exact: true }), 'Recycling')
    await allDay.click()
    await save.click()
    await expect(page.getByRole('main').getByText('All day')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Recycling' })).toBeVisible()
    await expectFitsPhone(page)
  })
})
