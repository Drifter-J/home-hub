import { expect, expectFitsPhone, openPhone, test, write } from '../flow.ts'

test('share costs and settle up', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const main = page.getByRole('main')
  const balance = main.locator('p', { hasText: 'Meldee owes you' })
  const rows = main.getByRole('listitem')
  const addExpense = page.getByRole('button', { name: '+ Add expense' })
  const what = page.getByLabel('What for')
  const cost = page.getByLabel('Cost in pounds')
  const save = page.getByRole('button', { name: 'Save' })

  await step('Money', 'Money keeps track of who owes whom. It starts level.', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Money' }).click()
    await expect(page.getByText('You are all settled up')).toBeVisible()
  })

  await step('Add an expense', 'Say what it was for and what it cost. It is split equally.', async () => {
    await addExpense.click()
    await write(what, 'Groceries')
    await write(cost, '38.40')
    await expect(page.getByText('Meldee owes you £19.20')).toBeVisible()
    await save.click()
    await expect(balance).toContainText('£19.20')
  })

  await step('Someone else paid', 'Choose who paid. Here Meldee did, so you owe half.', async () => {
    await addExpense.click()
    await write(what, 'Dinner at Dishoom')
    await write(cost, '52')
    await page.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Meldee' }).click()
    await save.click()
    await expect(rows).toHaveCount(2)
  })

  await step('An uneven split', 'Choose Amounts to say exactly what the other person’s share is.', async () => {
    await addExpense.click()
    await write(what, 'Trainers')
    await write(cost, '62.00')
    await page.getByRole('group', { name: 'Split' }).getByRole('button', { name: 'Amounts' }).click()
    await write(page.getByLabel('Meldee’s share in pounds'), '42')
    await save.click()
    /* 19.20 lent, 26.00 borrowed, 42.00 lent. */
    await expect(balance).toContainText('£35.20')
    await expect(rows).toHaveCount(3)
  })

  await step('A slip of the finger', 'An amount that isn’t pounds and pence can’t be saved.', async () => {
    await addExpense.click()
    await write(what, 'Bad')
    await write(cost, '12.345')
    await expect(page.getByText('Enter an amount such as 38.40')).toBeVisible()
    await expect(save).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(rows).toHaveCount(3)
  })

  await step('Settle up', 'When the money has been paid back, record it. The amount is filled in.', async () => {
    await page.getByRole('button', { name: 'Settle up' }).click()
    await expect(page.getByLabel('Amount in pounds')).toHaveValue('35.20')
    await page.getByRole('button', { name: 'Record payment' }).click()
    await expect(page.getByText('You are all settled up')).toBeVisible()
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
        from: 'jaye',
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
