import type { Locator } from '@playwright/test'
import { expect, expectFitsPhone, openPhone, openPhoneWith, pickDate, pickTime, test, write } from '../flow.ts'

test('add plans to the calendar', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const addPlan = page.getByRole('button', { name: 'Add a plan', exact: true })
  const allDay = page.getByRole('switch', { name: 'All day' })
  const save = page.getByRole('button', { name: 'Save plan' })

  await step('Add a plan', 'Name it and say whose it is. A new plan today starts at the next hour.', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Calendar' }).click()
    await addPlan.click()
    await write(page.getByLabel('Plan', { exact: true }), 'Ramen night')
    await page.getByRole('group', { name: 'Who' }).getByRole('button', { name: 'Both' }).click()
    await save.click()
    /* It is drawn on the day, with its times and whose it is, and the line under the title counts it. */
    await expect(page.getByRole('button', { name: /^Ramen night\s*\d\d:00 to \d\d:\d\d · Both$/ })).toBeVisible()
  })

  await step('An all-day plan', 'Turn on All day for a plan with no time.', async () => {
    await addPlan.click()
    await expect(allDay).toHaveAttribute('aria-checked', 'false')
    await write(page.getByLabel('Plan', { exact: true }), 'Recycling')
    await allDay.click()
    await save.click()
    await expect(page.getByRole('main').getByText('All day')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Recycling' })).toBeVisible()
    await expect(page.getByRole('main').getByText(/ · 2 plans$/)).toBeVisible()
    await expectFitsPhone(page)
  })
})

/** A Thursday morning, so the days and times are the same on every run. */
const NOW = new Date('2027-01-14T10:20:00Z')
const plan = (id: string, title: string, start?: number, end?: number, date = '2027-01-14') => ({
  id,
  owner: 'jay',
  title,
  date,
  start,
  end,
})

test('change or delete a plan', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  await openPhoneWith(page, { plans: [plan('a', 'Dentist', 600, 660), plan('b', 'Recycling')] }, '/#/calendar')
  const save = page.getByRole('button', { name: 'Save plan' })
  const sheet = page.getByRole('dialog', { name: 'Edit plan' })
  const time = page.getByRole('button', { name: /^Time, / })

  await step('Move it', 'Tap a plan to open it. An end before the start can’t be saved.', async () => {
    await page.getByRole('button', { name: /^Dentist/ }).click()
    await pickTime(time, '15:00', 'Starts')
    await expect(page.getByText('The end needs to be after the start.')).toBeVisible()
    await expect(save).toBeDisabled()
    await pickTime(time, '15:45', 'Ends')
    await save.click()
    await expect(page.getByText('Plan saved')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Dentist\s*15:00 to 15:45 · Jay$/ })).toBeVisible()
  })

  await step(
    'Another day',
    'Change the date and it moves to that day. The dots under each day show whose plans it has.',
    async () => {
      await page.getByRole('button', { name: 'Recycling' }).click()
      await pickDate(page.getByRole('button', { name: /^Date, / }), '2027-01-15')
      await save.click()
      await expect(page.getByRole('button', { name: 'Recycling' })).toBeHidden()
      await expect(page.getByRole('button', { name: 'Thursday 14 January' })).toHaveAccessibleDescription('1 plan: Jay')
      await expect(page.getByRole('button', { name: 'Friday 15 January' })).toHaveAccessibleDescription('1 plan: Jay')
      await page.getByRole('button', { name: 'Friday 15 January' }).click()
      await expect(page.getByRole('button', { name: 'Recycling' })).toBeVisible()
    },
  )

  await step('Changed your mind', 'Close the sheet and nothing changes, even if you cleared the name.', async () => {
    await page.getByRole('button', { name: 'Recycling' }).click()
    await sheet.getByRole('button', { name: 'Clear Plan' }).click()
    await expect(save).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(page.getByRole('button', { name: 'Recycling' })).toBeVisible()
  })

  await step('Delete it', 'Open the plan and tap Delete. Undo brings it back.', async () => {
    await page.getByRole('button', { name: 'Recycling' }).click()
    await page.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('button', { name: 'Recycling' })).toBeHidden()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('button', { name: 'Recycling' })).toBeVisible()
  })
})

test('look at other days', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  await openPhoneWith(page, {}, '/#/calendar')
  const time = page.getByRole('button', { name: /^Time, / })
  const day = (name: string) => page.getByRole('button', { name, exact: true })

  await step('Weeks', 'The arrows go a week back or forward.', async () => {
    await page.getByRole('button', { name: 'Next week' }).click()
    await expect(day('Thursday 21 January')).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Previous week' }).click()
    await expect(day('Thursday 14 January')).toHaveAttribute('aria-pressed', 'true')
  })

  await step(
    'A day',
    'Tap a day to open it. Only today has the line for now. A plan added on another day starts at 9.',
    async () => {
      await expect(page.getByText('Now, 10:20')).toBeVisible()
      await day('Saturday 16 January').click()
      await expect(page.getByText('Now, 10:20')).toBeHidden()
      await page.getByRole('button', { name: 'Add a plan', exact: true }).click()
      await expect(time).toHaveAccessibleName('Time, 09:00 to 10:00')
      await page.keyboard.press('Escape')
      await expect(time).toBeHidden()
    },
  )

  await step('An hour', 'Tap an empty hour to add a plan at that time.', async () => {
    await page.getByRole('button', { name: 'Add a plan at 14:00' }).click()
    await expect(time).toHaveAccessibleName('Time, 14:00 to 15:00')
    await page.keyboard.press('Escape')
    await expect(time).toBeHidden()
  })

  await step('Back to today', 'One tap brings you back.', async () => {
    const back = page.getByRole('button', { name: 'Back to today' })
    const textSize = (words: Locator) => words.evaluate((element) => getComputedStyle(element).fontSize)
    const backSize = await textSize(back)
    await back.click()
    expect(await textSize(page.getByText('This week', { exact: true }))).toBe(backSize)
    await expect(day('Thursday 14 January')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Back to today' })).toBeHidden()
  })
})

test('plans that clash sit side by side, and the rest are counted', async ({ page }) => {
  await page.clock.setFixedTime(NOW)
  const plans = ['Yoga', 'Dentist', 'Lunch', 'Call'].map((title) => plan(title, title, 720, 780))
  await openPhoneWith(page, { plans }, '/#/calendar')
  await expect(page.getByRole('button', { name: /^Yoga/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Dentist/ })).toBeVisible()
  await expect(page.getByRole('button', { name: '+2', exact: true })).toBeVisible()
})
