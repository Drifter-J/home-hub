import { readFile } from 'node:fs/promises'
import { expect, openPhoneWith, test } from '../flow.ts'

test('export your data', { tag: '@tutorial' }, async ({ page, step }) => {
  /* A computer may offer its own share sheet, which a test can't reach. Without one, the file is downloaded. */
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined }))
  await page.clock.setFixedTime(new Date('2027-01-14T10:20:00Z'))
  const todo = (id: string, list: string, title: string) => ({ id, list, title, createdAt: 1 })
  await openPhoneWith(
    page,
    { todos: [todo('a', 'jaye', 'Water the plants'), todo('b', 'meldee', 'Post the parcel')] },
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
