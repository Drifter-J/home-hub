import { expect, expectFitsPhone, isoToday, openPhoneWith, test, write } from '../flow.ts'

/** Plans as the Google sync leaves them: one waiting for an answer, one only Google can change, one that repeats. */
test('open plans that came from Google Calendar', { tag: '@tutorial' }, async ({ context, page, step }) => {
  /* Morning, so every plan is still to come. */
  await context.clock.install({ time: new Date(`${isoToday()}T09:00:00Z`) })
  const plan = (id: string, title: string, rest: object) => ({ id, title, date: isoToday(), owner: 'both', ...rest })
  const saved = {
    plans: [
      plan('a', 'Ramen night', { start: 720, end: 840, tentative: true, google: 'open' }),
      plan('b', 'Busy', { owner: 'jaye', google: 'locked' }),
      plan('c', 'Yoga', { owner: 'meldee', start: 480, end: 540, google: 'repeat' }),
      plan('d', 'Late film', { owner: 'jaye', start: 1320, end: 1440, google: 'open' }),
    ],
  }
  await page.addInitScript((data) => {
    localStorage.setItem('hub-me', 'jaye')
    localStorage.setItem('hub-data-v1', data)
  }, JSON.stringify(saved))
  await page.goto('/')

  await step('On Home', 'A plan someone hasn’t accepted yet says Tentative.', async () => {
    await expect(page.getByText('Tentative, 12:00')).toBeVisible()
    await page.getByRole('link', { name: 'Today’s plans, open the calendar' }).click()
  })

  await step(
    'Waiting for an answer',
    'A dashed outline and the word tentative mean someone hasn’t accepted yet.',
    async () => {
      await page.getByRole('button', { name: /^Ramen night\s*12:00 to 14:00 · Both · tentative$/ }).click()
      await expect(page.getByText('Not accepted by everyone yet.')).toBeVisible()
    },
  )
  await page.keyboard.press('Escape')

  await step('One day of a repeating plan', 'Change its name or time for that day only.', async () => {
    await page.getByRole('button', { name: /^Yoga/ }).click()
    await expect(page.getByText(/for this day only/)).toBeVisible()
    await expect(page.getByRole('group', { name: 'Who' })).toBeHidden()
    await expectFitsPhone(page)
  })
  await page.keyboard.press('Escape')

  await step(
    'Until midnight',
    'A plan that ends at midnight shows 00:00, and can be changed like any other.',
    async () => {
      await page.getByRole('button', { name: /^Late film/ }).click()
      await expect(page.getByRole('button', { name: 'Time, 22:00 to 00:00' })).toContainText('2 hr')
      await write(page.getByLabel('Plan', { exact: true }), 'Late film, screen 2')
      await page.getByRole('button', { name: 'Save plan' }).click()
      await expect(page.getByRole('button', { name: /^Late film, screen 2/ })).toBeVisible()
    },
  )

  await step('Private and shared events', 'Private ones just say Busy. Change these in Google Calendar.', async () => {
    await page.getByRole('button', { name: 'Busy' }).click()
    await expect(page.getByText(/only be changed in Google Calendar/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save plan' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Delete' })).toBeHidden()
  })
})

test('a tentative plan stays tentative when it is renamed, and someone else’s can only be read', async ({ page }) => {
  const plan = (id: string, title: string, rest: object) => ({ id, title, date: isoToday(), tentative: true, ...rest })
  await openPhoneWith(page, {
    plans: [
      plan('a', 'Trip', { owner: 'both', google: 'open' }),
      plan('b', 'Party', { owner: 'jaye', start: 720, end: 840, google: 'locked' }),
    ],
  })
  await expect(page.getByText('Tentative, All day')).toBeVisible()
  await page.getByRole('link', { name: 'Today’s plans, open the calendar' }).click()
  await page.getByRole('button', { name: /^Trip\s*All day, tentative$/ }).click()
  await write(page.getByLabel('Plan', { exact: true }), 'Weekend away')
  await page.getByRole('button', { name: 'Save plan' }).click()
  await expect(page.getByRole('button', { name: /^Weekend away\s*All day, tentative$/ })).toBeVisible()

  await page.getByRole('button', { name: /^Party\s*12:00 to 14:00 · Jaye · tentative$/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Party' })
  await expect(sheet.getByText(/, 12:00 to 14:00$/)).toBeVisible()
  await expect(sheet.getByText('Not accepted by everyone yet.')).toBeVisible()
})
