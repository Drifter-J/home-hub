import { expect, openPhoneWith, test } from '../flow.ts'

test('asks who is using the phone, then opens Home', { tag: '@tutorial' }, async ({ page, step }) => {
  await step('Say who you are', 'The first time, the app asks whose phone this is.', async () => {
    await page.goto('/')
    await expect(page.getByRole('img', { name: 'Home hub' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Who is using this phone?' })).toBeVisible()
    await page.getByRole('button', { name: 'Jaye' }).click()
  })

  await step('Home', 'Home opens, with today at a glance.', async () => {
    const tabs = page.getByRole('navigation', { name: 'Main' })
    await expect(tabs.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('Nothing due today')).toBeVisible()
  })
})

test('an address that doesn’t exist opens Home', async ({ page }) => {
  await openPhoneWith(page, {}, '/#/recipes')
  await expect(page.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText('Nothing due today')).toBeVisible()
})
