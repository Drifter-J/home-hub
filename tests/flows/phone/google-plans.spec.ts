import { expect, expectFitsPhone, isoToday, test } from '../flow.ts'

/** Plans as the Google sync leaves them: one waiting for an answer, one only Google can change, one that repeats. */
test('open plans that came from Google Calendar', { tag: '@tutorial' }, async ({ page, step }) => {
  const plan = (id: string, title: string, rest: object) => ({ id, title, date: isoToday(), owner: 'both', ...rest })
  const saved = {
    plans: [
      plan('a', 'Ramen night', { start: 720, end: 840, tentative: true, google: 'open' }),
      plan('b', 'Busy', { owner: 'jaye', google: 'locked' }),
      plan('c', 'Yoga', { owner: 'meldee', start: 480, end: 540, google: 'repeat' }),
    ],
  }
  await page.addInitScript((data) => {
    localStorage.setItem('hub-me', 'jaye')
    localStorage.setItem('hub-data-v1', data)
  }, JSON.stringify(saved))
  await page.goto('/#/calendar')

  await step('Waiting for an answer', 'A dashed outline means someone hasn’t accepted yet.', async () => {
    await page.getByRole('button', { name: 'Ramen night 12:00 tentative' }).click()
    await expect(page.getByText('Not accepted by everyone yet.')).toBeVisible()
  })
  await page.keyboard.press('Escape')

  await step('One day of a repeating plan', 'Change its name or time for that day only.', async () => {
    await page.getByRole('button', { name: /^Yoga/ }).click()
    await expect(page.getByText(/for this day only/)).toBeVisible()
    await expect(page.getByRole('group', { name: 'Who' })).toBeHidden()
    await expectFitsPhone(page)
  })
  await page.keyboard.press('Escape')

  await step('Private and shared events', 'Private ones just say Busy. Change these in Google Calendar.', async () => {
    await page.getByRole('button', { name: 'Busy' }).click()
    await expect(page.getByText(/only be changed in Google Calendar/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Delete' })).toBeHidden()
  })
})
