import { expect, expectFitsPhone, openPhone, openPhoneWith, pickTime, test } from '../flow.ts'
import type { Page } from '@playwright/test'

const fromTimes = (page: Page) => page.getByRole('button', { name: /^From, / })
const untilTimes = (page: Page) => page.getByRole('button', { name: /^Until, / })

test('one wall time after another can be set without stopping', async ({ page, step }) => {
  await openPhone(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click()
  const from = fromTimes(page)
  const until = untilTimes(page)

  await step('From, then Until', 'Set the start, then tap the end and set that.', async () => {
    await pickTime(from.first(), '06:45')
    /* You are back on the time you changed, with the next one a tap away. */
    await expect(from.first()).toBeFocused()
    await pickTime(until.first(), '08:15')
    await expect(from.first()).toHaveText('06:45')
    await expect(until.first()).toHaveText('08:15')
  })

  await step('Two times that are the same', 'Changing one leaves the other as it was.', async () => {
    await page.getByRole('button', { name: 'Add time' }).click()
    await page.getByRole('button', { name: 'Add time' }).click()
    await pickTime(from.nth(2), '11:30')
    await expect(from.nth(2)).toHaveText('11:30')
    await expect(until.nth(2)).toHaveText('12:30')
    await expect(from.nth(3)).toHaveText('12:00')
    await expect(until.nth(3)).toHaveText('13:00')
  })

  await step('Change one, then remove it', 'One tap on the bin is enough.', async () => {
    await pickTime(until.nth(2), '12:45')
    await page.getByRole('button', { name: 'Remove this time' }).nth(2).click()
    await expect(from).toHaveCount(3)
    await expect(from.nth(2)).toHaveText('12:00')
    await expect(until.nth(2)).toHaveText('13:00')
  })
})

test('choose when the wall is on', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const from = fromTimes(page)
  const until = untilTimes(page)
  const reset = page.getByRole('button', { name: 'Reset' })
  const addTime = page.getByRole('button', { name: 'Add time' })
  const expectUsualTimes = async () => {
    await expect(from).toHaveCount(2)
    await expect(from.nth(0)).toHaveText('07:30')
    await expect(until.nth(0)).toHaveText('09:00')
    await expect(from.nth(1)).toHaveText('17:30')
    await expect(until.nth(1)).toHaveText('19:00')
  }

  await step('Settings', 'More has the settings. The wall is on in the morning and the evening.', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expectUsualTimes()
  })

  await step('Remove a time', 'Tap the bin beside a time to remove it.', async () => {
    await page.getByRole('button', { name: 'Remove this time' }).first().click()
    await expect(from).toHaveCount(1)
    await expect(from).toHaveText('17:30')
  })

  await step('Add times', 'Add as many as you like, then set each one.', async () => {
    await addTime.click()
    await addTime.click()
    /* Two new times that are the same are both shown. */
    await expect(from).toHaveCount(3)
    await expect(from.nth(1)).toHaveText('12:00')
    await expect(from.nth(2)).toHaveText('12:00')
  })

  await step('Reset', 'Reset puts the morning and evening back.', async () => {
    await reset.click()
    /* Nothing is left over on screen from the times that were removed. */
    await expectUsualTimes()
  })

  await step('Waking the wall', 'Choose how long the wall stays on after someone touches it.', async () => {
    const wake = page
      .getByRole('region', { name: 'Wall screen' })
      .getByRole('group', { name: 'When someone wakes it, stay on for' })
    await wake.getByRole('button', { name: '30 min' }).click()
    await expect(wake.getByRole('button', { name: '30 min' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('region', { name: 'Saving' })).toHaveText('Everything is savedOn this device only.')
    await expectFitsPhone(page)
  })
})

test('a new From moves an Until you haven’t chosen', async ({ page, step }) => {
  await openPhoneWith(page, {}, '/#/more')
  const from = fromTimes(page).nth(2)
  const until = untilTimes(page).nth(2)
  const backwards = page.getByText('An end needs to be after its start, or that time is ignored.')

  await step('Not chosen yet', 'A time you add is an hour long. Move From, and Until is an hour later.', async () => {
    await page.getByRole('button', { name: 'Add time' }).click()
    await pickTime(from, '14:15')
    await expect(until).toHaveText('15:15')
  })

  await step('Chosen', 'Set Until yourself, and it stays while it is still after From.', async () => {
    await pickTime(until, '16:00')
    await pickTime(from, '13:30')
    await expect(until).toHaveText('16:00')
    await pickTime(from, '16:00')
    await expect(until).toHaveText('17:00')
  })

  await step('Until midnight', 'It goes no later than 00:00, and you can pick that yourself too.', async () => {
    await pickTime(from, '23:20')
    await expect(until).toHaveText('00:00')
    await expect(backwards).toBeHidden()
    await pickTime(until, '23:50')
    await pickTime(until, '00:00')
    await expect(until).toHaveText('00:00')
    await expect(backwards).toBeHidden()
  })
})

test('set the wall’s times by hand', async ({ page, step }) => {
  await openPhoneWith(page, {}, '/#/more')
  const from = fromTimes(page)
  const until = untilTimes(page)
  const remove = page.getByRole('button', { name: 'Remove this time' })
  const backwards = page.getByText('An end needs to be after its start, or that time is ignored.')

  await step('Change a time', 'Each time is kept as soon as you tap Done.', async () => {
    await pickTime(from.first(), '06:45')
    await pickTime(until.first(), '08:15')
    await page.reload()
    await expect(from.first()).toHaveText('06:45')
    await expect(until.first()).toHaveText('08:15')
    /* The evening is as it was. */
    await expect(from.nth(1)).toHaveText('17:30')
  })

  await step('A slip', 'An end before its start is pointed out.', async () => {
    await pickTime(until.first(), '05:00')
    await expect(backwards).toBeVisible()
    await pickTime(until.first(), '08:00')
    await expect(backwards).toBeHidden()
  })

  await step('Changed your mind', 'Reset puts the time back. Closing without Done changes nothing.', async () => {
    const sheet = page.getByRole('dialog', { name: 'From' })
    const hour = (name: string) => sheet.getByRole('radiogroup', { name: 'Hour' }).getByRole('radio', { name })
    await from.first().click()
    await hour('03').click()
    await sheet.getByRole('button', { name: 'Reset' }).click()
    await expect(hour('06')).toBeChecked()
    await hour('04').click()
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(from.first()).toHaveText('06:45')
    await page.reload()
    await expect(from.first()).toHaveText('06:45')
    await expect(until.first()).toHaveText('08:00')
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
  await who.getByRole('button', { name: 'Mel' }).click()
  await expect(who.getByRole('button', { name: 'Mel' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(who.getByRole('button', { name: 'Mel' })).toHaveAttribute('aria-pressed', 'true')
})
