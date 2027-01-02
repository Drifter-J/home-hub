import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, expectFitsPhone, openPhone, openPhoneWith, pickDate, swipeLeft, test, write } from '../flow.ts'

/** Taps the three dots beside what is owed, and answers the sheet they open. */
async function openActions(page: Page) {
  const balance = page.getByRole('main').getByRole('region', { name: 'Balance' })
  await balance.getByRole('button', { name: 'More actions' }).click()
  return page.getByRole('dialog', { name: 'More actions' })
}

/** Does one of the things behind the three dots. */
const choose = async (page: Page, action: 'Search and filter' | 'Settle up' | 'Export CSV') =>
  (await openActions(page)).getByRole('button', { name: action }).click()

test('share costs and settle up', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const main = page.getByRole('main')
  const balance = main.getByRole('region', { name: 'Balance' })
  const rows = main.getByRole('listitem')
  const addExpense = page.getByRole('button', { name: 'Add expense' })
  const what = page.getByLabel('What for', { exact: true })
  const cost = page.getByLabel('Cost in pounds', { exact: true })
  const save = page.getByRole('button', { name: 'Save' })

  await step('Money', 'Money keeps track of who owes whom. It starts level.', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Money' }).click()
    await expect(balance).toContainText('You are all settled up')
  })

  await step(
    'More actions',
    'The three dots by the balance hold the rest. Search and export wait for an expense.',
    async () => {
      const actions = await openActions(page)
      for (const name of ['Search and filter', 'Export CSV'])
        await expect(actions.getByRole('button', { name })).toBeDisabled()
      await expectFitsPhone(page)
      await page.keyboard.press('Escape')
      await expect(actions).toBeHidden()
    },
  )

  await step('Add an expense', 'Say what it was for and what it cost. It is split equally.', async () => {
    await addExpense.click()
    await write(what, 'Groceries')
    await write(cost, '38.40')
    await expect(page.getByText('Mel owes you £19.20')).toBeVisible()
    await save.click()
    await expect(balance).toContainText('Mel owes you')
    await expect(balance).toContainText('£19.20')
    await expect(rows).toContainText(['Jay paid'])
    await expect(rows).toContainText(['Mel owes £19.20'])
  })

  await step('Someone else paid', 'Choose who paid. Here Mel did, so you owe half.', async () => {
    await addExpense.click()
    await write(what, 'Dinner at Dishoom')
    await write(cost, '52')
    await page.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Mel' }).click()
    await save.click()
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: 'Dinner at Dishoom' })).toContainText('Mel paid')
    await expect(rows.filter({ hasText: 'Dinner at Dishoom' })).toContainText('You owe £26.00')
  })

  await step('An uneven split', 'Choose Amounts to say exactly what the other person’s share is.', async () => {
    await addExpense.click()
    await write(what, 'Trainers')
    await write(cost, '62.00')
    await page.getByRole('group', { name: 'Split' }).getByRole('button', { name: 'Amounts' }).click()
    await write(page.getByLabel('Mel’s share in pounds', { exact: true }), '42')
    await save.click()
    /* 19.20 lent, 26.00 borrowed, 42.00 lent. */
    await expect(balance).toContainText('£35.20')
    await expect(rows).toHaveCount(3)
  })

  await step(
    'A slip of the finger',
    'An amount that isn’t pounds and pence can’t be saved. Tap the cross in the field to start it again.',
    async () => {
      await addExpense.click()
      await write(what, 'Bad')
      await write(cost, '12.345')
      await expect(page.getByText('Enter an amount such as 38.40')).toBeVisible()
      await expect(save).toBeDisabled()
      await page.getByRole('button', { name: 'Clear Cost in pounds' }).click()
      await expect(cost).toHaveValue('')
      await expect(page.getByText('Enter an amount such as 38.40')).toBeHidden()
      await expect(save).toBeDisabled()
      await page.keyboard.press('Escape')
      await expect(rows).toHaveCount(3)
    },
  )

  await step('Settle up', 'When the money has been paid back, tap the three dots to record it.', async () => {
    await choose(page, 'Settle up')
    await expect(page.getByLabel('Amount in pounds', { exact: true })).toHaveValue('35.20')
    await page.getByRole('button', { name: 'Record payment' }).click()
    await expect(balance).toContainText('You are all settled up')
    await expectFitsPhone(page)
  })
})

test('a long history shows six months at a time', async ({ page, step }) => {
  await openPhone(page)

  await step('Years of entries', 'Eight months of payments are put straight into saved data.', async () => {
    await page.evaluate(() => {
      const money = Array.from({ length: 8 }, (_, i) => ({
        kind: 'payment',
        id: `old${i}`,
        date: `2020-0${i + 1}-01`,
        createdAt: 1,
        from: 'jay',
        pence: 100,
      }))
      localStorage.setItem('hub-data-v1', JSON.stringify({ money }))
    })
    await page.reload()
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Money' }).click()
  })

  await step('Show older', 'Six months are drawn at first, and the rest on request.', async () => {
    const months = page.getByRole('main').getByRole('heading', { level: 2 })
    await expect(months).toHaveCount(6)
    await page.getByRole('button', { name: 'Show older' }).click()
    await expect(months).toHaveCount(8)
    await expect(page.getByRole('button', { name: 'Show older' })).toBeHidden()
  })
})

test('split a cost another way', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhoneWith(page, {}, '/#/money')
  const split = page.getByRole('group', { name: 'Split' })
  const save = page.getByRole('button', { name: 'Save' })

  await step('Owed in full', 'You paid, but it was all for them.', async () => {
    await page.getByRole('button', { name: 'Add expense' }).click()
    await write(page.getByLabel('What for', { exact: true }), 'Train ticket')
    await write(page.getByLabel('Cost in pounds', { exact: true }), '40')
    await split.getByRole('button', { name: 'Owed in full' }).click()
    await expect(page.getByText('Mel owes you £40.00')).toBeVisible()
  })

  await step(
    'Your own share',
    'If they paid, Amounts asks for your share. It can’t be more than the cost.',
    async () => {
      await page.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Mel' }).click()
      await split.getByRole('button', { name: 'Amounts' }).click()
      await write(page.getByLabel('Your share in pounds', { exact: true }), '41')
      await expect(page.getByText('The share can’t be more than the cost')).toBeVisible()
      await expect(save).toBeDisabled()
      await page.getByRole('button', { name: 'Clear Your share in pounds' }).click()
      await expect(page.getByText('The share can’t be more than the cost')).toBeHidden()
      await write(page.getByLabel('Your share in pounds', { exact: true }), '4.125')
      await expect(page.getByText('Enter an amount such as 38.40')).toBeVisible()
      await expect(save).toBeDisabled()
      await write(page.getByLabel('Your share in pounds', { exact: true }), '0')
      await expect(page.getByText('Nothing owed')).toBeVisible()
      await write(page.getByLabel('Your share in pounds', { exact: true }), '15')
      await expect(page.getByText('You owe Mel £15.00')).toBeVisible()
      await save.click()
      const balance = page.getByRole('main').getByRole('region', { name: 'Balance' })
      await expect(balance).toContainText('You owe Mel')
      await expect(balance).toContainText('£15.00')
    },
  )

  await step('The name last', 'Fill the form in any order. Save waits until it has a name.', async () => {
    const share = page.getByLabel('Mel’s share in pounds', { exact: true })
    const tooMuch = page.getByText('The share can’t be more than the cost')
    await page.getByRole('button', { name: 'Add expense' }).click()
    await split.getByRole('button', { name: 'Amounts' }).click()
    await write(share, '25')
    /* With no cost yet, there is nothing for the share to be more than. */
    await expect(share).toHaveAttribute('aria-invalid', 'false')
    await write(page.getByLabel('Cost in pounds', { exact: true }), '30')
    await expect(share).toHaveAttribute('aria-invalid', 'false')
    await expect(tooMuch).toBeHidden()
    await expect(save).toBeDisabled()
    await write(page.getByLabel('What for', { exact: true }), 'Cinema')
    await expect(page.getByText('Mel owes you £25.00')).toBeVisible()
    await expect(save).toBeEnabled()
  })
})

test('add an expense for another day', { tag: '@tutorial' }, async ({ page, step }) => {
  /* A Thursday in January, so the months are the same on every run. */
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  await openPhoneWith(page, {}, '/#/money')
  const main = page.getByRole('main')
  const date = page.getByRole('button', { name: /^Date, / })
  const save = page.getByRole('button', { name: 'Save' })

  await step('Choose the day', 'The date starts as today. Change it to any day, past or future.', async () => {
    await page.getByRole('button', { name: 'Add expense' }).click()
    await expect(date).toContainText('Today')
    await write(page.getByLabel('What for', { exact: true }), 'Boiler repair')
    await write(page.getByLabel('Cost in pounds', { exact: true }), '90')
    await pickDate(date, '2026-11-08')
    /* Another year is named, so last November isn't taken for the next one. */
    await expect(date).toHaveText('Sunday 8 November 2026')
    await expectFitsPhone(page)
    await save.click()
  })

  await step('Find it by its date', 'It is listed under the month it belongs to.', async () => {
    await expect(main.getByRole('heading', { name: 'November 2026' })).toBeVisible()
    /* The month is the heading, so the row gives the day. */
    await expect(main.getByRole('listitem').filter({ hasText: 'Boiler repair' })).toContainText('Jay paid · Sun 8')
    await main
      .getByRole('listitem')
      .getByRole('button', { name: /^Boiler repair/ })
      .click()
    await expect(page.getByRole('dialog')).toContainText('Sunday 8 November')
  })

  await step('A day still to come', 'A cost you already know about can go in early.', async () => {
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Add expense' }).click()
    await write(page.getByLabel('What for', { exact: true }), 'Concert tickets')
    await write(page.getByLabel('Cost in pounds', { exact: true }), '60')
    await pickDate(date, '2027-03-20')
    await save.click()
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['March 2027', 'November 2026'])
  })
})

test('look back at an entry and delete it', { tag: '@tutorial' }, async ({ page, step }) => {
  const entry = { date: '2027-01-14', createdAt: 1 }
  const expense = { ...entry, kind: 'expense', pence: 1000, shares: { mel: 500, jay: 500 } }
  const money = [
    { ...expense, id: 'a', title: 'Pizza', paidBy: 'jay' },
    { ...expense, id: 'b', title: 'Taxi', paidBy: 'mel', addedBy: 'jay' },
    { ...entry, kind: 'payment', id: 'c', from: 'mel', pence: 200 },
  ]
  await openPhoneWith(page, { money }, '/#/money')
  const rows = page.getByRole('main').getByRole('listitem')
  const sheet = page.getByRole('dialog')

  await step('Open an expense', 'Tap an entry to see who paid, how it was shared and who added it.', async () => {
    await rows.getByRole('button', { name: /^Pizza/ }).click()
    await expect(sheet).toContainText('Thursday 14 January')
    await expect(sheet).toContainText('Mel owes you £5.00')
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await rows.getByRole('button', { name: /^Taxi/ }).click()
    await expect(sheet).toContainText('You owe Mel £5.00')
    /* Either of you can add what the other one paid. */
    await expect(sheet).toContainText('Added by Jay')
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })

  await step('Delete it', 'A payment recorded by mistake can go. Undo brings it back.', async () => {
    await expect(rows.filter({ hasText: 'Mel paid Jay' })).toContainText('Payment · Thu 14')
    await rows.getByRole('button', { name: /^Mel paid Jay/ }).click()
    await expect(sheet).toContainText('£2.00')
    await sheet.getByRole('button', { name: 'Delete' }).click()
    await expect(rows).toHaveCount(2)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveCount(3)
  })
})

test('correct an expense', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const expense = { kind: 'expense', date: '2027-01-14', createdAt: 1, paidBy: 'jay' }
  const money = [
    { ...expense, id: 'a', title: 'Dinner', pence: 125000, shares: { mel: 62500, jay: 62500 } },
    { ...expense, id: 'b', title: 'Trainers', pence: 6200, shares: { mel: 4200, jay: 2000 } },
  ]
  await openPhoneWith(page, { money }, '/#/money')
  const rows = page.getByRole('main').getByRole('listitem')
  const sheet = page.getByRole('dialog', { name: 'Edit expense' })
  const cost = sheet.getByLabel('Cost in pounds', { exact: true })
  const date = sheet.getByRole('button', { name: /^Date, / })
  const save = sheet.getByRole('button', { name: 'Save' })

  await step('Open it and tap Edit', 'The form opens with everything as it was saved.', async () => {
    await rows.getByRole('button', { name: /^Dinner/ }).click()
    await page.getByRole('dialog', { name: 'Dinner' }).getByRole('button', { name: 'Edit' }).click()
    await expect(sheet.getByLabel('What for', { exact: true })).toHaveValue('Dinner')
    await expect(cost).toHaveValue('1250.00')
    await expect(sheet.getByRole('button', { name: 'Equally' })).toHaveAttribute('aria-pressed', 'true')
  })

  await step('Put it right', 'Change anything: the name, the cost, who paid, the split or the date.', async () => {
    await sheet.getByRole('button', { name: 'Clear What for' }).click()
    await write(sheet.getByLabel('What for', { exact: true }), 'Dinner at Dishoom')
    await write(cost, '56')
    await sheet.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Mel' }).click()
    await pickDate(date, '2027-01-09')
    await expectFitsPhone(page)
  })

  await step('Save, or undo', 'Save changes it for both of you. Undo puts it back as it was.', async () => {
    await save.click()
    await expect(sheet).toBeHidden()
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: 'Dinner at Dishoom' })).toContainText('Mel paid · Sat 9')
    await expect(rows.filter({ hasText: 'Dinner at Dishoom' })).toContainText('You owe £28.00')
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows.filter({ hasText: 'Dinner' })).toContainText('£1,250.00')
    await expect(rows.filter({ hasText: 'Dinner' })).toContainText('Jay paid · Thu 14')
  })

  await step('An uneven split', 'The other person’s share is filled in too.', async () => {
    await rows.getByRole('button', { name: /^Trainers/ }).click()
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(sheet.getByLabel('Mel’s share in pounds', { exact: true })).toHaveValue('42.00')
    /* The keyboard is still in the sheet, though the button it was on has gone. */
    await page.keyboard.press('Tab')
    expect(await sheet.evaluate((element) => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })
})

test('find an expense', { tag: '@tutorial' }, async ({ page, step }) => {
  const expense = { kind: 'expense', createdAt: 1, pence: 1000, paidBy: 'jay', shares: { mel: 500, jay: 500 } }
  const money = [
    { ...expense, id: 'a', title: 'Train tickets', date: '2027-01-14', addedBy: 'jay' },
    { ...expense, id: 'b', title: 'Groceries', date: '2027-01-12', addedBy: 'jay' },
    { ...expense, id: 'c', title: 'Coach and train', date: '2026-11-08', addedBy: 'mel' },
    { kind: 'payment', id: 'd', createdAt: 1, date: '2027-01-10', from: 'mel', pence: 200, addedBy: 'mel' },
  ]
  const groups = [{ id: 'g', name: 'Trip', currency: 'EUR', createdAt: 1 }]
  await openPhoneWith(page, { money, groups }, '/#/money')
  const main = page.getByRole('main')
  const rows = main.getByRole('listitem')
  const search = page.getByRole('searchbox', { name: 'Search by name' })

  await step('Search and filter', 'It is behind the three dots, so your expenses come first.', async () => {
    await expect(rows).toHaveCount(4)
    await expect(search).toBeHidden()
    await choose(page, 'Search and filter')
    await expect(search).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  await step('Search by name', 'Type any part of the name. Matches from every month are listed.', async () => {
    await write(search, 'train')
    await expect(rows).toHaveCount(2)
    await expect(rows).toContainText(['Train tickets', 'Coach and train'])
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['January 2027', 'November 2026'])
    /* Searching is only for looking: what is owed is still counted from everything. */
    await expect(main.getByRole('region', { name: 'Balance' })).toContainText('£13.00')
    await expectFitsPhone(page)
  })

  await step('No match', 'It says so when nothing has that name. Tap the cross to see everything again.', async () => {
    await write(search, 'boiler')
    await expect(main.getByText('Nothing matches.')).toBeVisible()
    await main.getByRole('button', { name: 'Clear Search by name' }).click()
    await expect(rows).toHaveCount(4)
  })
  await step('Who added it', 'Choose a person to see only what they added, whoever paid.', async () => {
    const addedBy = main.getByRole('group', { name: 'Added by' })
    await addedBy.getByRole('button', { name: 'Mel' }).click()
    await expect(rows).toContainText(['Mel paid Jay', 'Coach and train'])
    await write(search, 'train')
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Coach and train')
    await addedBy.getByRole('button', { name: 'You' }).click()
    await expect(rows).toContainText(['Train tickets'])
    await expect(rows).toHaveCount(1)
    await expectFitsPhone(page)
  })

  await step('Your own entries', 'What you add from now on counts as yours.', async () => {
    await write(search, '')
    await page.getByRole('button', { name: 'Add expense' }).click()
    await write(page.getByLabel('What for', { exact: true }), 'Cinema')
    await write(page.getByLabel('Cost in pounds', { exact: true }), '20')
    await page.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Mel' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(rows).toHaveCount(3)
    await expect(rows.filter({ hasText: 'Cinema' })).toContainText('Mel paid')
  })

  await step('Put it away', 'Closing the search shows everything again.', async () => {
    await write(search, 'train')
    await expect(rows).toHaveCount(1)
    /* Asking for it again while it is open changes nothing. */
    await choose(page, 'Search and filter')
    await expect(search).toHaveValue('train')
    await main.getByRole('button', { name: 'Close search and filter' }).click()
    await expect(search).toBeHidden()
    await expect(rows).toHaveCount(5)
  })

  await step('Switch group', 'The search is put away too, so each group opens with everything in it.', async () => {
    await choose(page, 'Search and filter')
    await write(search, 'train')
    await expect(rows).toHaveCount(2)
    for (const [from, to] of [
      ['Home', /^Trip/],
      ['Trip', /^Home/],
    ] as const) {
      await main.getByRole('button', { name: `Group, ${from}` }).click()
      await page.getByRole('dialog').getByRole('button', { name: to }).click()
    }
    await expect(rows).toHaveCount(5)
    await expect(search).toBeHidden()
  })
})

test('swipe an entry to delete it', { tag: '@tutorial' }, async ({ page, step }) => {
  const expense = { kind: 'expense', date: '2027-01-14', createdAt: 1, pence: 1000, paidBy: 'jay' }
  const shares = { mel: 500, jay: 500 }
  const money = [
    { ...expense, id: 'a', title: 'Pizza', shares },
    { ...expense, id: 'b', title: 'Taxi', shares },
  ]
  await openPhoneWith(page, { money }, '/#/money')
  const rows = page.getByRole('main').getByRole('listitem')
  const remove = page.getByRole('button', { name: 'Delete Pizza' })

  await step('Swipe left', 'Swipe an entry to the left to find its delete button.', async () => {
    await expect(remove).not.toBeInViewport()
    await swipeLeft(rows.filter({ hasText: 'Pizza' }))
    await expect(remove).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Delete Taxi' })).not.toBeInViewport()
    await expectFitsPhone(page)
  })

  await step('Delete it', 'Tap it and the entry goes. Undo brings it back.', async () => {
    await remove.click()
    await expect(rows).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('region', { name: 'Balance' })).toContainText('£5.00')
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveCount(2)
    await expect(remove).not.toBeInViewport()
  })
})

test('pay back part of what is owed', async ({ page, step }) => {
  const shares = { mel: 0, jay: 3000 }
  const owed = { kind: 'expense', id: 'a', title: 'Gift', date: '2027-01-14', pence: 3000, paidBy: 'mel', shares }
  await openPhoneWith(page, { money: [{ ...owed, createdAt: 1 }] }, '/#/money')
  const amount = page.getByLabel('Amount in pounds', { exact: true })
  const record = page.getByRole('button', { name: 'Record payment' })

  await step('Not now', 'Closing the sheet records nothing.', async () => {
    await choose(page, 'Settle up')
    await expect(amount).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(amount).toBeHidden()
  })

  await step('Part of it', 'The amount can be less than what is owed, but not more.', async () => {
    await choose(page, 'Settle up')
    await expect(page.getByText('Jay paid Mel')).toBeVisible()
    await write(amount, '31')
    await expect(page.getByText('That’s more than the £30.00 owed.')).toBeVisible()
    await expect(record).toBeDisabled()
    await page.getByRole('button', { name: 'Clear Amount in pounds' }).click()
    await expect(page.getByText('That’s more than the £30.00 owed.')).toBeHidden()
    await expect(record).toBeDisabled()
    await write(amount, '10')
    await record.click()
    const balance = page.getByRole('main').getByRole('region', { name: 'Balance' })
    await expect(balance).toContainText('You owe Mel')
    await expect(balance).toContainText('£20.00')
  })
})

test('record a payment from either of you', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhoneWith(page, {}, '/#/money')
  const main = page.getByRole('main')
  const balance = main.getByRole('region', { name: 'Balance' })
  const sheet = page.getByRole('dialog', { name: 'Record a payment' })
  const paidBy = sheet.getByRole('group', { name: 'Paid by' })
  const you = paidBy.getByRole('button', { name: 'You' })
  const mel = paidBy.getByRole('button', { name: 'Mel' })
  const amount = sheet.getByLabel('Amount in pounds', { exact: true })
  const record = sheet.getByRole('button', { name: 'Record payment' })

  await step(
    'Before anything is owed',
    'Tap the three dots, then Settle up. Type the amount and choose who paid it.',
    async () => {
      await choose(page, 'Settle up')
      await expect(you).toHaveAttribute('aria-pressed', 'true')
      await expect(sheet).toContainText('Jay paid Mel')
      await expect(amount).toHaveValue('')
      await expect(record).toBeDisabled()
      await write(amount, '20')
      await mel.click()
      await expect(sheet).toContainText('Mel paid Jay')
      await expect(amount).toHaveValue('20')
      await expectFitsPhone(page)
      await record.click()
      await expect(balance).toContainText('You owe Mel')
      await expect(balance).toContainText('£20.00')
      await expect(main.getByRole('listitem')).toContainText(['Mel paid Jay'])
    },
  )

  await step(
    'Whoever owes comes first',
    'When something is owed, that person and the amount are filled in.',
    async () => {
      await choose(page, 'Settle up')
      await expect(you).toHaveAttribute('aria-pressed', 'true')
      await expect(amount).toHaveValue('20.00')
    },
  )

  await step('The other way', 'Choose the other person if they paid. It adds to what is owed.', async () => {
    await mel.click()
    await expect(amount).toHaveValue('')
    /* Changing your mind fills in what is owed again. */
    await you.click()
    await expect(amount).toHaveValue('20.00')
    await mel.click()
    await write(amount, '45')
    /* A second tap on the same person loses nothing. */
    await mel.click()
    await expect(amount).toHaveValue('45')
    await record.click()
    await expect(balance).toContainText('You owe Mel')
    await expect(balance).toContainText('£65.00')
  })
})

test('export your expenses', { tag: '@tutorial' }, async ({ page, step }) => {
  /* A computer may offer its own share sheet, which a test can't reach. Without one, the file is downloaded. */
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined }))
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const expense = { kind: 'expense', createdAt: 1 }
  const money = [
    { kind: 'payment', id: 'c', createdAt: 1, date: '2027-01-10', from: 'mel', pence: 1000 },
    {
      ...expense,
      id: 'b',
      title: 'Dinner, Dishoom',
      date: '2027-01-05',
      pence: 5200,
      paidBy: 'mel',
      shares: { mel: 2600, jay: 2600 },
      /* Chosen by a person, so the export doesn't guess. */
      category: 'Entertainment',
    },
    {
      ...expense,
      id: 'a',
      title: 'Lidl',
      date: '2026-12-28',
      pence: 3840,
      paidBy: 'jay',
      shares: { mel: 1920, jay: 1920 },
    },
  ]
  await openPhoneWith(page, { money }, '/#/money')

  await step(
    'Export CSV',
    'Save every expense and payment as a spreadsheet, whatever you are searching for.',
    async () => {
      await choose(page, 'Search and filter')
      await write(page.getByRole('searchbox', { name: 'Search by name' }), 'Lidl')
      const saved = page.waitForEvent('download')
      await choose(page, 'Export CSV')
      const file = await saved
      expect(file.suggestedFilename()).toBe('home-2027-01-14.csv')
      const lines = (await readFile(await file.path(), 'utf8')).split('\n')
      expect(lines).toEqual([
        '\uFEFFDate,Description,Category,Cost,Currency,Mel,Jay',
        '',
        '2026-12-28,Lidl,Groceries,38.40,GBP,-19.20,19.20',
        '2027-01-05,"Dinner, Dishoom",Entertainment,52.00,GBP,26.00,-26.00',
        '2027-01-10,Mel paid Jay,Payment,10.00,GBP,10.00,-10.00',
        '',
        '2027-01-14,Total balance, , ,GBP,16.80,-16.80',
        '',
      ])
      await expectFitsPhone(page)
    },
  )
})

test('put an expense in a category', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhoneWith(page, {}, '/#/money')
  const rows = page.getByRole('main').getByRole('listitem')
  const sheet = page.getByRole('dialog')
  const what = sheet.getByLabel('What for', { exact: true })
  const category = sheet.getByRole('combobox', { name: 'Category' })
  const save = sheet.getByRole('button', { name: 'Save' })
  const pick = async (name: string) => {
    await category.click()
    await page.getByRole('option', { name, exact: true }).click()
  }

  await step('It picks itself', 'The category follows the name as you type.', async () => {
    await page.getByRole('button', { name: 'Add expense' }).click()
    await expect(category).toHaveText('Etc')
    await write(what, 'Council tax')
    await expect(category).toHaveText('Bills')
    await write(what, 'Lidl')
    await expect(category).toHaveText('Groceries')
  })

  await step(
    'Choose another',
    'If the guess is wrong, choose one yourself. It then stays as you left it.',
    async () => {
      await write(what, 'Gold mine')
      await expect(category).toHaveText('Etc')
      await pick('Dining out')
      await write(what, 'Gold mine, Lidl after')
      await expect(category).toHaveText('Dining out')
      await write(sheet.getByLabel('Cost in pounds', { exact: true }), '52')
      await expectFitsPhone(page)
      await save.click()
    },
  )

  await step('See it, or change it', 'Open the expense to see its category. Tap Edit to change it.', async () => {
    await rows.getByRole('button', { name: /^Gold mine/ }).click()
    await expect(sheet).toContainText('CategoryDining out')
    await sheet.getByRole('button', { name: 'Edit' }).click()
    await expect(category).toHaveText('Dining out')
    await pick('Entertainment')
    await save.click()
    await rows.getByRole('button', { name: /^Gold mine/ }).click()
    await expect(sheet).toContainText('CategoryEntertainment')
  })
})

test('keep a trip apart from home', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const lidl = { kind: 'expense', id: 'a', title: 'Lidl', date: '2027-01-12', createdAt: 1, pence: 3840 }
  const money = [{ ...lidl, paidBy: 'jay', shares: { mel: 1920, jay: 1920 } }]
  await openPhoneWith(page, { money }, '/#/money')
  const main = page.getByRole('main')
  const balance = main.getByRole('region', { name: 'Balance' })
  const rows = main.getByRole('listitem')
  const sheet = page.getByRole('dialog')
  const group = main.getByRole('button', { name: /^Group, / })
  const save = sheet.getByRole('button', { name: 'Save' })
  const pick = async (field: string, option: string) => {
    await sheet.getByRole('combobox', { name: field }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }

  await step('Start a group', 'Give the trip a name and the currency you will mostly pay in.', async () => {
    await group.click()
    await expect(sheet.getByRole('button', { name: /^Home/ })).toContainText('Mel owes you £19.20')
    await expect(sheet.getByRole('button', { name: 'Edit this group' })).toBeHidden()
    await sheet.getByRole('button', { name: 'New group' }).click()
    await expect(save).toBeDisabled()
    await write(sheet.getByLabel('Name', { exact: true }), 'Japan')
    await pick('Usual currency', 'Japanese yen')
    await expectFitsPhone(page)
    await save.click()
    await expect(group).toHaveText('Japan')
    await expect(balance).toContainText('¥0')
    await expect(main).toContainText('No expenses yet. Tap + to add the first one.')
  })

  await step('Pay in yen', 'New expenses start in the trip’s currency. Yen have no pence.', async () => {
    await page.getByRole('button', { name: 'Add expense' }).click()
    await write(sheet.getByLabel('What for', { exact: true }), 'Ryokan')
    await write(sheet.getByLabel('Cost in yen', { exact: true }), '480.50')
    await expect(sheet).toContainText('Enter an amount such as 3840')
    await write(sheet.getByLabel('Cost in yen', { exact: true }), '48000')
    await sheet.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Mel' }).click()
    await expect(sheet).toContainText('You owe Mel ¥24,000')
    await save.click()
    await expect(balance).toContainText('¥24,000')
  })

  await step('Or in pounds', 'Change the currency for anything else. Each one keeps its own balance.', async () => {
    await page.getByRole('button', { name: 'Add expense' }).click()
    await write(sheet.getByLabel('What for', { exact: true }), 'Flights')
    await pick('Currency', 'GBP')
    await write(sheet.getByLabel('Cost in pounds', { exact: true }), '1240')
    await expectFitsPhone(page)
    await save.click()
    await expect(balance).toContainText('Mel owes you£620.00')
    await expect(balance).toContainText('You owe Mel¥24,000')
    await rows.getByRole('button', { name: /^Ryokan/ }).click()
    await expect(sheet).toContainText('Mel’s share¥24,000')
    await sheet.getByRole('button', { name: 'Edit' }).click()
    await expect(sheet.getByLabel('Cost in yen', { exact: true })).toHaveValue('48000')
    await page.keyboard.press('Escape')
  })

  await step('Settle one at a time', 'Choose which currency has been paid back.', async () => {
    await choose(page, 'Settle up')
    await expect(sheet.getByLabel('Amount in pounds', { exact: true })).toHaveValue('620.00')
    await pick('What to settle', 'You owe Mel ¥24,000')
    await expect(sheet.getByLabel('Amount in yen', { exact: true })).toHaveValue('24000')
    await sheet.getByRole('button', { name: 'Record payment' }).click()
    await expect(balance).not.toContainText('¥')
    await expect(balance).toContainText('£620.00')
  })

  await step('Back to Home', 'Money stays on the trip until you switch. Home is just as you left it.', async () => {
    const tabs = page.getByRole('navigation', { name: 'Main' })
    await tabs.getByRole('link', { name: 'Calendar' }).click()
    await tabs.getByRole('link', { name: 'Money' }).click()
    await expect(group).toHaveText('Japan')
    await group.click()
    await expectFitsPhone(page)
    await sheet.getByRole('button', { name: /^Home/ }).click()
    await expect(balance).toContainText('£19.20')
    await expect(rows).toHaveCount(1)
  })
})

test('rename or delete a group', async ({ page, step }) => {
  const groups = [
    { id: 'f', name: 'Older one', currency: 'USD', createdAt: 1 },
    { id: 'g', name: 'Trip', currency: 'EUR', createdAt: 2 },
  ]
  const taxi = { kind: 'expense', id: 'a', title: 'Taxi', date: '2027-01-14', createdAt: 1, pence: 1000, group: 'g' }
  const money = [{ ...taxi, currency: 'EUR', paidBy: 'jay', shares: { mel: 500, jay: 500 } }]
  await openPhoneWith(page, { groups, money }, '/#/money')
  const main = page.getByRole('main')
  const sheet = page.getByRole('dialog')
  const group = main.getByRole('button', { name: /^Group, / })
  const edit = async () => {
    await group.click()
    await sheet.getByRole('button', { name: 'Edit this group' }).click()
  }

  await step('Rename it', 'What is in it stays.', async () => {
    await group.click()
    /* Home is always first, then the newest. */
    await expect(sheet.getByRole('listitem')).toContainText(['Home', 'Trip', 'Older one'])
    await sheet.getByRole('button', { name: /^Trip/ }).click()
    await edit()
    await sheet.getByRole('button', { name: 'Clear Name' }).click()
    await expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await write(sheet.getByLabel('Name', { exact: true }), 'Lisbon')
    await expect(sheet.getByRole('button', { name: 'Delete' })).toBeDisabled()
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(group).toHaveText('Lisbon')
    await expect(main.getByRole('listitem')).toContainText('€10.00')
  })

  await step('Delete it', 'Once nothing is in it, it can go. Undo brings it back.', async () => {
    await main.getByRole('listitem').getByRole('button', { name: /^Taxi/ }).click()
    await sheet.getByRole('button', { name: 'Delete' }).click()
    await edit()
    await sheet.getByRole('button', { name: 'Delete' }).click()
    await expect(group).toHaveText('Home')
    await page.getByRole('button', { name: 'Undo' }).click()
    await group.click()
    await expect(sheet.getByRole('button', { name: /^Lisbon/ })).toBeVisible()
  })
})

test('refresh Money and stay in the group', async ({ page, step }) => {
  const groups = [
    { id: 'f', name: 'Older one', currency: 'USD', createdAt: 1 },
    { id: 'g', name: 'Trip', currency: 'EUR', createdAt: 2 },
  ]
  await openPhoneWith(page, { groups }, '/#/calendar')
  const tabs = page.getByRole('navigation', { name: 'Main' })
  const sheet = page.getByRole('dialog')
  const group = page.getByRole('main').getByRole('button', { name: /^Group, / })
  const pick = async (name: string) => {
    await group.click()
    await sheet.getByRole('button', { name }).click()
    await expect(group).toHaveText(name)
  }

  await step('Refresh in a group', 'The address names the group, so you are still in it.', async () => {
    await tabs.getByRole('link', { name: 'Money' }).click()
    await pick('Older one')
    await pick('Trip')
    await expect(page).toHaveURL(/#\/money\?group=g$/)
    await page.reload()
    await expect(group).toHaveText('Trip')
  })

  await step('Go back', 'Changing group is not a step of its own, so Back goes to the tab before.', async () => {
    await page.goBack()
    await expect(tabs.getByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page')
    await page.goForward()
    await expect(group).toHaveText('Trip')
  })

  await step('Refresh in Home', 'Home is Money’s plain address.', async () => {
    await pick('Home')
    await expect(page).toHaveURL(/#\/money$/)
    await page.reload()
    await expect(group).toHaveText('Home')
  })

  await step('Refresh on another tab', 'Money was not on screen, so it starts on Home.', async () => {
    await pick('Trip')
    await tabs.getByRole('link', { name: 'Calendar' }).click()
    await page.reload()
    await tabs.getByRole('link', { name: 'Money' }).click()
    await expect(group).toHaveText('Home')
  })
})
