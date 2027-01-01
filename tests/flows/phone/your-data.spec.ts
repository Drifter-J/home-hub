import { readFile } from 'node:fs/promises'
import { PASSWORD, SHARED_URL, signInJay } from '../account.ts'
import { expect, expectFitsPhone, openPhoneWith, test, write } from '../flow.ts'

test('export your data', { tag: '@tutorial' }, async ({ page, step }) => {
  /* A computer may offer its own share sheet, which a test can't reach. Without one, the file is downloaded. */
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined }))
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const todo = (id: string, list: string, title: string) => ({ id, list, title, createdAt: 1 })
  await openPhoneWith(
    page,
    { todos: [todo('a', 'jay', 'Water the plants'), todo('b', 'mel', 'Post the parcel')] },
    '/#/more',
  )

  await step('Export my data', 'Save your to-dos and plans, and everything you share, as one file.', async () => {
    const saved = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export my data' }).click()
    const file = await saved
    expect(file.suggestedFilename()).toBe('home-hub-jay-2027-01-14.json')
    const held = JSON.parse(await readFile(await file.path(), 'utf8')) as { todos: { title: string }[] }
    /* Mel's own are for Mel to export. */
    expect(held.todos.map(({ title }) => title)).toEqual(['Water the plants'])
  })
})

test.describe('with an account', () => {
  test.use({ baseURL: SHARED_URL })

  test('delete your account', { tag: '@tutorial' }, async ({ context, page, step }) => {
    const { deleted } = await signInJay(context)
    await page.goto('/#/more')
    const sheet = page.getByRole('dialog', { name: 'Delete your account?' })

    await step('Delete my account', 'It says what goes and what stays. What you share stays for Mel.', async () => {
      await page.getByRole('button', { name: 'Delete my account' }).click()
      await expect(sheet.getByText(/Mel keeps shared money, plans for both and the Groceries list/)).toBeVisible()
      await expectFitsPhone(page)
    })

    await step('Changed your mind', 'Keep it closes the sheet, and nothing is deleted.', async () => {
      await sheet.getByRole('button', { name: 'Keep it' }).click()
      await expect(sheet).toBeHidden()
    })

    await step('Your password', 'Nothing is deleted without it, so an unlocked phone isn’t enough.', async () => {
      await page.getByRole('button', { name: 'Delete my account' }).click()
      await write(sheet.getByLabel('Your password', { exact: true }), 'a wrong one')
      await sheet.getByRole('button', { name: 'Delete' }).click()
      await expect(sheet.getByRole('alert')).toHaveText('That email or password isn’t right.')
      expect(deleted).toEqual([])
      await sheet.getByRole('button', { name: 'Clear Your password' }).click()
      await expect(sheet.getByLabel('Your password', { exact: true })).toHaveValue('')
    })

    await step('Deleted', 'Your account is gone for good, and this phone is cleared.', async () => {
      await write(sheet.getByLabel('Your password', { exact: true }), PASSWORD)
      await sheet.getByRole('button', { name: 'Delete' }).click()
      await expect(page.getByText('Your account has been deleted.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
      expect(deleted).toEqual([{ action: 'delete', everything: false }])
    })
  })

  test('the last person to leave is told everything goes', async ({ context, page }) => {
    await signInJay(context, { alone: true })
    await page.goto('/#/more')
    await page.getByRole('button', { name: 'Delete my account' }).click()
    await expect(page.getByText(/Nobody else is left, so everything is deleted for good/)).toBeVisible()
  })
})
