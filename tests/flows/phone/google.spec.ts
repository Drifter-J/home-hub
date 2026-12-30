import { SHARED_URL, signInJaye } from '../account.ts'
import { expect, expectFitsPhone, test } from '../flow.ts'

test.use({ baseURL: SHARED_URL })

test('connect Google Calendar', { tag: '@tutorial' }, async ({ context, page, step }) => {
  const meldee = await signInJaye(context)
  const tabs = page.getByRole('navigation', { name: 'Main' })
  const google = page.getByRole('region', { name: 'Google Calendar' })
  await page.goto('/')
  await expect(page.getByText('No more plans today')).toBeVisible()

  await step('Before you start', 'Share both calendars with the hub’s Google account. Then open More.', async () => {
    await tabs.getByRole('link', { name: 'More' }).click()
    await expect(google.getByText('Not connected', { exact: true })).toBeVisible()
    await expect(google.getByText(/Not connected, so plans added here stay in the hub/)).toBeVisible()
  })

  await step('Connect', 'Google asks you to agree. Use the hub’s account, not your own.', async () => {
    await page.getByRole('button', { name: 'Connect Google Calendar' }).click()
    await page.getByRole('link', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: 'Google Calendar is connected' })).toBeVisible()
    await page.getByRole('link', { name: 'Open Home hub' }).click()
  })

  await step('A reminder on Home', 'Until the calendars are chosen, Home says what is left to do.', async () => {
    await tabs.getByRole('link', { name: 'Home' }).click()
    await page.getByRole('link', { name: /Choose whose calendar is whose/ }).click()
    await expect(page.getByRole('button', { name: 'Choose calendars' })).toBeVisible()
  })

  await step('Say whose calendar is whose', 'This decides each plan’s colour. You only do it once.', async () => {
    await page.getByRole('button', { name: 'Choose calendars' }).click()
    const save = page.getByRole('button', { name: 'Save' })
    const choose = async (field: string, calendar: string) => {
      await page.getByRole('combobox', { name: field }).click()
      await page.getByRole('option', { name: calendar, exact: true }).click()
      await expect(page.getByRole('combobox', { name: field })).toHaveText(calendar)
    }
    await choose('Meldee’s calendar', 'Meldee')
    await expect(save).toBeDisabled()
    await choose('Jaye’s calendar', 'Jaye')
    await expectFitsPhone(page)
    await save.click()
    await expect(google.getByText(/^Up to date at \d\d:\d\d\.$/)).toBeVisible()
    await expect(google.getByText('Connected', { exact: true })).toBeVisible()
  })

  await step('An invitation', 'Until everyone accepts, a plan for both has a dashed outline.', async () => {
    /* Coming back to the app fetches the newest plans. */
    await page.reload()
    await tabs.getByRole('link', { name: 'Calendar' }).click()
    await expect(page.getByRole('button', { name: /^Dentist\s*10:00/ })).toBeVisible()
    const invitation = page.getByRole('button', { name: /^Ramen night\s*12:00 to 14:00 · Both · tentative$/ })
    await expect(invitation).toBeVisible()
  })

  await step(
    'Accepted',
    'Once Meldee accepts in Google Calendar, it turns solid. It is never shown twice.',
    async () => {
      meldee.accept()
      await page.reload()
      const accepted = page.getByRole('button', { name: /^Ramen night\s*12:00 to 14:00 · Both$/ })
      await expect(accepted).toHaveCount(1)
      await expect(page.getByText('tentative')).toHaveCount(0)
    },
  )

  await step(
    'Join someone’s plan',
    'Make Meldee’s plan one for both, and you are the one Google invites.',
    async () => {
      await page.getByRole('button', { name: /^Dentist\s*10:00/ }).click()
      await page.getByRole('group', { name: 'Who' }).getByRole('button', { name: 'Both' }).click()
      await expect(page.getByText(/^You get a Google invitation\./)).toBeVisible()
      await expectFitsPhone(page)
    },
  )
})
