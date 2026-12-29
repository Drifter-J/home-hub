import { expect, expectFitsPhone, openPhone, test } from '../flow.ts'

test('choose when the wall is on', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const from = page.getByLabel('From')
  const until = page.getByLabel('Until')
  const usualTimes = page.getByRole('button', { name: 'Usual times' })
  const addTime = page.getByRole('button', { name: '+ Add a time' })
  const expectUsualTimes = async () => {
    await expect(from).toHaveCount(2)
    await expect(from.nth(0)).toHaveValue('07:30')
    await expect(until.nth(0)).toHaveValue('09:00')
    await expect(from.nth(1)).toHaveValue('17:30')
    await expect(until.nth(1)).toHaveValue('19:00')
  }

  await step('Settings', 'More has the settings. The wall is on in the morning and the evening.', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expectUsualTimes()
  })

  await step('Remove a time', 'Tap the cross beside a time to remove it.', async () => {
    await page.getByRole('button', { name: 'Remove this time' }).first().click()
    await expect(from).toHaveCount(1)
    await expect(from).toHaveValue('17:30')
  })

  await step('Add times', 'Add as many as you like, then set each one.', async () => {
    await addTime.click()
    await addTime.click()
    /* Two new times that are the same are both shown. */
    await expect(from).toHaveCount(3)
    await expect(from.nth(1)).toHaveValue('12:00')
    await expect(from.nth(2)).toHaveValue('12:00')
  })

  await step('Usual times', 'Usual times puts the morning and evening back.', async () => {
    await usualTimes.click()
    /* Nothing is left over on screen from the times that were removed. */
    await expectUsualTimes()
  })

  await step('Waking the wall', 'Choose how long the wall stays on after someone touches it.', async () => {
    const wake = page.getByRole('group', { name: 'When someone wakes it, stay on for' })
    await wake.getByRole('button', { name: '30 min' }).click()
    await expect(wake.getByRole('button', { name: '30 min' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('Everything is saved on this device only.')).toBeVisible()
    await expectFitsPhone(page)
  })
})
