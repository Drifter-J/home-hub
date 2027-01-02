import { expect, expectFitsPhone, openPhoneWith, test } from '../flow.ts'

/** A Thursday morning, so the days and times are the same on every run. */
const NOW = new Date('2027-01-14T10:20:00Z')

test('pick a time', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  const dentist = { id: 'a', owner: 'jay', title: 'Dentist', date: '2027-01-14', start: 600, end: 660 }
  await openPhoneWith(page, { plans: [dentist] }, '/#/calendar')
  const time = page.getByRole('button', { name: /^Time, / })
  const sheet = page.getByRole('dialog', { name: 'Time' })
  const howLong = sheet.getByRole('group', { name: 'How long' })
  const starts = sheet.getByRole('button', { name: /^Starts/ })
  const ends = sheet.getByRole('button', { name: /^Ends/ })
  const hours = sheet.getByRole('radiogroup', { name: 'Hour' })
  const minutes = sheet.getByRole('radiogroup', { name: 'Minute' })
  const done = sheet.getByRole('button', { name: /^Done/ })

  await step(
    'Open the time',
    'A plan shows its start, its end and how long that is. Tap it to change them.',
    async () => {
      await page.getByRole('button', { name: /^Dentist/ }).click()
      await expect(time).toHaveAccessibleName('Time, 10:00 to 11:00')
      await expect(time).toContainText('1 hr')
      await time.click()
      await expect(hours.getByRole('radio', { name: '10' })).toBeChecked()
      await expect(minutes.getByRole('radio', { name: '00' })).toBeChecked()
    },
  )

  await step(
    'Scroll or tap',
    'Scroll a column and it settles on a time, or tap one. Minutes go in fives. The end is an hour later, until you pick one.',
    async () => {
      await hours.hover()
      await page.mouse.wheel(0, 96)
      await expect(hours.getByRole('radio', { name: '12' })).toBeChecked()
      await minutes.getByRole('radio', { name: '10' }).click()
      await expect(starts).toHaveText('Starts12:10')
      await expect(ends).toHaveText('Ends13:10')
      await expectFitsPhone(page)
    },
  )

  await step(
    'The end',
    'Switch to Ends. Times at or before the start are greyed out and can’t be picked.',
    async () => {
      await ends.click()
      await expect(hours.getByRole('radio', { name: '11' })).toBeDisabled()
      /* Tapping one anyway changes nothing. */
      await hours.getByRole('radio', { name: '09' }).click({ force: true })
      await expect(ends).toHaveText('Ends13:10')
      await hours.getByRole('radio', { name: '13' }).click()
      await minutes.getByRole('radio', { name: '25' }).click()
      await expect(done).toHaveText('Done · 1 hr 15 min')
    },
  )

  await step('How long', 'Or tap a length, and the end is set from the start.', async () => {
    await howLong.getByRole('button', { name: '1.5 hr' }).click()
    await expect(ends).toHaveText('Ends13:40')
    await expect(howLong.getByRole('button', { name: '1.5 hr' })).toHaveAttribute('aria-pressed', 'true')
  })

  await step('Reset or Done', 'Reset puts back the times it opened with. Done keeps the new ones.', async () => {
    await sheet.getByRole('button', { name: 'Reset' }).click()
    await expect(starts).toHaveText('Starts10:00')
    await expect(ends).toHaveText('Ends11:00')
    await howLong.getByRole('button', { name: '30 min' }).click()
    await done.click()
    await expect(time).toHaveAccessibleName('Time, 10:00 to 10:30')
    await expect(time).toContainText('30 min')
  })

  await step('Changed your mind', 'Close the sheet without Done and the times stay as they were.', async () => {
    await time.click()
    await howLong.getByRole('button', { name: '2 hr' }).click()
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(time).toHaveAccessibleName('Time, 10:00 to 10:30')
  })
})

test('an end you choose stays when the start moves', async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  const dentist = { id: 'a', owner: 'jay', title: 'Dentist', date: '2027-01-14', start: 600, end: 690 }
  await openPhoneWith(page, { plans: [dentist] }, '/#/calendar')
  const time = page.getByRole('button', { name: /^Time, / })
  const sheet = page.getByRole('dialog', { name: 'Time' })
  const starts = sheet.getByRole('button', { name: /^Starts/ })
  const ends = sheet.getByRole('button', { name: /^Ends/ })
  const hour = (name: string) => sheet.getByRole('radiogroup', { name: 'Hour' }).getByRole('radio', { name })

  await step('Not chosen yet', 'The end is an hour after the start, wherever the start goes.', async () => {
    await page.getByRole('button', { name: /^Dentist/ }).click()
    await time.click()
    /* Looking at the end, or tapping the one it has, doesn't choose it. */
    await ends.click()
    await hour('11').click()
    await starts.click()
    await hour('12').click()
    await expect(ends).toHaveText('Ends13:00')
  })

  await step('Chosen', 'Pick an end and it stays there, so the plan gets longer or shorter.', async () => {
    await ends.click()
    await hour('16').click()
    await starts.click()
    await hour('14').click()
    await expect(ends).toHaveText('Ends16:00')
    await hour('09').click()
    await expect(ends).toHaveText('Ends16:00')
  })

  await step('Too late for it', 'A start at or past the end moves it an hour on, and it follows again.', async () => {
    await hour('16').click()
    await expect(ends).toHaveText('Ends17:00')
    await hour('10').click()
    await expect(ends).toHaveText('Ends11:00')
  })

  await step('A length', 'Tapping a length chooses the end too. Reset forgets it.', async () => {
    await sheet.getByRole('button', { name: '2 hr' }).click()
    await hour('11').click()
    await expect(ends).toHaveText('Ends12:00')
    await hour('09').click()
    await expect(ends).toHaveText('Ends12:00')
    await sheet.getByRole('button', { name: 'Reset' }).click()
    await expect(ends).toHaveText('Ends11:30')
    await hour('09').click()
    await expect(ends).toHaveText('Ends10:00')
    await sheet.getByRole('button', { name: /^Done/ }).click()
    await expect(time).toHaveAccessibleName('Time, 09:00 to 10:00')
  })
})

test('a plan late in the evening can end at midnight, and no later', async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  await openPhoneWith(page, {}, '/#/calendar')
  const time = page.getByRole('button', { name: /^Time, / })
  const sheet = page.getByRole('dialog', { name: 'Time' })
  const howLong = sheet.getByRole('group', { name: 'How long' })

  await step('A minute that isn’t a five', 'It is shown as it is, and kept unless you change it.', async () => {
    await page.getByRole('button', { name: 'Add a plan at 23:00' }).click()
    await expect(time).toHaveAccessibleName('Time, 23:00 to 23:59')
    await time.click()
    await sheet.getByRole('button', { name: /^Ends/ }).click()
    await expect(sheet.getByRole('radiogroup', { name: 'Minute' }).getByRole('radio', { name: '59' })).toBeChecked()
    await sheet.getByRole('button', { name: /^Done/ }).click()
    await expect(time).toHaveAccessibleName('Time, 23:00 to 23:59')
  })

  await step('Until midnight', 'An hour from 23:00 ends at 00:00. Longer than that isn’t offered.', async () => {
    await time.click()
    await expect(howLong.getByRole('button', { name: '1.5 hr' })).toBeDisabled()
    await howLong.getByRole('button', { name: '1 hr' }).click()
    await sheet.getByRole('button', { name: /^Done/ }).click()
    await expect(time).toHaveAccessibleName('Time, 23:00 to 00:00')
    await expect(time).toContainText('1 hr')
  })
})

test('pick a date', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  const todos = [{ id: 'a', list: 'jay', title: 'Fix shelf', createdAt: 1 }]
  await openPhoneWith(page, { todos }, '/#/todos')
  const due = page.getByRole('button', { name: /^Due, / })
  const sheet = page.getByRole('dialog', { name: 'Due' })
  const month = sheet.getByRole('heading', { level: 3 })
  const day = (name: string) => sheet.getByRole('button', { name, exact: true })

  await step('Open the date', 'Tap a date to see its month. Weeks start on Monday, and today is ringed.', async () => {
    await page.getByRole('button', { name: /^Fix shelf/ }).click()
    await expect(due).toHaveText('No date')
    await due.click()
    await expect(month).toHaveText('January 2027')
    await expect(day('Thursday 14 January')).toHaveAttribute('aria-current', 'date')
    await expectFitsPhone(page)
  })

  await step('Another month', 'The arrows go a month back or forward. Tap a day to pick it.', async () => {
    await sheet.getByRole('button', { name: 'Previous month' }).click()
    await expect(month).toHaveText('December 2026')
    await sheet.getByRole('button', { name: 'Next month' }).click()
    await sheet.getByRole('button', { name: 'Next month' }).click()
    await expect(month).toHaveText('February 2027')
    await day('Tuesday 2 February').click()
    await expect(sheet).toBeHidden()
    await expect(due).toHaveText('Tuesday 2 February')
  })

  await step('Today and tomorrow', 'One tap picks either. The day you chose is filled in.', async () => {
    await due.click()
    await expect(day('Tuesday 2 February')).toHaveAttribute('aria-pressed', 'true')
    await day('Tomorrow').click()
    await expect(due).toHaveText('Friday 15 JanuaryTomorrow')
    await due.click()
    await day('Today').click()
    await expect(due).toHaveText('Thursday 14 JanuaryToday')
  })

  await step('Changed your mind', 'Close the sheet and the date stays as it was.', async () => {
    await due.click()
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(due).toHaveText('Thursday 14 JanuaryToday')
  })
})

test('pick a time and a date with the keyboard', async ({ page, step }) => {
  await page.clock.setFixedTime(NOW)
  await openPhoneWith(page, {}, '/#/more')

  await step('A time', 'The arrow keys move a column one step, and the focus goes with it.', async () => {
    const from = page.getByRole('button', { name: /^From, / }).first()
    const sheet = page.getByRole('dialog', { name: 'From' })
    await from.press('Enter')
    await sheet.getByRole('radio', { name: '07' }).focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowUp')
    await expect(sheet.getByRole('radio', { name: '08' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(sheet.getByRole('radiogroup', { name: 'Minute' }).getByRole('radio', { name: '30' })).toBeFocused()
    await page.keyboard.press('ArrowUp')
    /* Any other key is left alone. */
    await page.keyboard.press('a')
    await sheet.getByRole('button', { name: 'Done' }).press('Enter')
    await expect(from).toHaveText('08:25')
  })

  await step('A date', 'The arrow keys move a day or a week, into the next month if need be.', async () => {
    await page.goto('/#/money')
    await page.getByRole('button', { name: 'Add expense' }).click()
    const date = page.getByRole('button', { name: /^Date, / })
    const sheet = page.getByRole('dialog', { name: 'Date' })
    await date.press('Enter')
    await sheet.getByRole('button', { name: 'Thursday 14 January' }).focus()
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowRight'])
      await page.keyboard.press(key)
    await expect(sheet.getByRole('heading', { level: 3 })).toHaveText('January 2027')
    await expect(sheet.getByRole('button', { name: 'Friday 29 January' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(sheet.getByRole('heading', { level: 3 })).toHaveText('February 2027')
    await page.keyboard.press('Enter')
    await expect(date).toHaveText('Friday 5 February')
  })
})
