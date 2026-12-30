import { expect, expectFitsPhone, openPhone, openPhoneWith, test } from '../flow.ts'

test('one wall time after another can be typed without stopping', async ({ page, step }) => {
  await openPhone(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click()
  const from = page.getByLabel('From')
  const until = page.getByLabel('Until')

  await step('From, then Until', 'Set the start, tap the end and carry on typing.', async () => {
    await from.first().click()
    await from.first().fill('06:45')
    await until.first().click()
    await expect(until.first()).toBeFocused()
    await until.first().fill('08:15')
    await until.first().blur()
    await expect(from.first()).toHaveValue('06:45')
    await expect(until.first()).toHaveValue('08:15')
  })

  await step('Two times that are the same', 'Changing one leaves the other as it was.', async () => {
    await page.getByRole('button', { name: '+ Add a time' }).click()
    await page.getByRole('button', { name: '+ Add a time' }).click()
    await from.nth(2).click()
    await from.nth(2).fill('11:30')
    await from.nth(3).click()
    await expect(from.nth(3)).toBeFocused()
    await expect(from.nth(2)).toHaveValue('11:30')
    await expect(from.nth(3)).toHaveValue('12:00')
  })

  await step('Change one, then remove it', 'One tap on the cross is enough.', async () => {
    await until.nth(2).click()
    await until.nth(2).fill('12:30')
    await page.getByRole('button', { name: 'Remove this time' }).nth(2).click()
    await expect(from).toHaveCount(3)
    await expect(from.nth(2)).toHaveValue('12:00')
    await expect(until.nth(2)).toHaveValue('13:00')
  })
})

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

test('set the wall’s times by hand', async ({ page, step }) => {
  await openPhoneWith(page, {}, '/#/more')
  const from = page.getByLabel('From')
  const until = page.getByLabel('Until')
  const remove = page.getByRole('button', { name: 'Remove this time' })
  const backwards = page.getByText('An end needs to be after its start, or that time is ignored.')

  await step('Change a time', 'Each time is kept as soon as you leave it.', async () => {
    await from.first().fill('06:45')
    await from.first().blur()
    await until.first().fill('08:15')
    await until.first().blur()
    await page.reload()
    await expect(from.first()).toHaveValue('06:45')
    await expect(until.first()).toHaveValue('08:15')
    /* The evening is as it was. */
    await expect(from.nth(1)).toHaveValue('17:30')
  })

  await step('A slip', 'An end before its start is pointed out. An empty time changes nothing.', async () => {
    await until.first().fill('05:00')
    await until.first().blur()
    await expect(backwards).toBeVisible()
    await until.first().fill('08:00')
    await until.first().blur()
    await expect(backwards).toBeHidden()
    await from.first().fill('')
    await from.first().blur()
    await until.first().fill('')
    await until.first().blur()
    await page.reload()
    await expect(from.first()).toHaveValue('06:45')
    await expect(until.first()).toHaveValue('08:00')
  })

  await step('No times at all', 'The wall then stays off until someone touches it.', async () => {
    await remove.first().click()
    await remove.click()
    await expect(page.getByText('No times set, so the wall stays off until someone wakes it.')).toBeVisible()
  })
})

test('hand the phone to the other person', async ({ page }) => {
  await openPhoneWith(page, {}, '/#/more')
  const who = page.getByRole('group', { name: 'Who is using this phone' })
  await who.getByRole('button', { name: 'Meldee' }).click()
  await expect(who.getByRole('button', { name: 'Meldee' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(who.getByRole('button', { name: 'Meldee' })).toHaveAttribute('aria-pressed', 'true')
})
