import {
  expect,
  expectFitsPhone,
  isoToday,
  openPhone,
  openPhoneWith,
  pickDate,
  pickTime,
  swipeLeft,
  test,
  write,
} from '../flow.ts'

test('keep to-dos and a shopping list', { tag: '@tutorial' }, async ({ page, step }) => {
  await openPhone(page)
  const tabs = page.getByRole('navigation', { name: 'Main' })
  const list = (name: string) => page.getByRole('region', { name, exact: true })
  const add = page.getByRole('button', { name: 'Add to a list' })
  const sheet = page.getByRole('dialog', { name: 'Add' })
  const lists = sheet.getByRole('group', { name: 'List' })
  const todo = sheet.getByLabel('To-do', { exact: true })
  const summary = (text: string) => page.getByText(text, { exact: true })

  await step(
    'Add a to-do',
    'Tap + to add. It starts on your own list. Give it a name and, if you like, a day.',
    async () => {
      await tabs.getByRole('link', { name: 'To-dos' }).click()
      await expect(summary('Nothing to do or buy')).toBeVisible()
      await add.click()
      await expect(lists.getByRole('button', { name: 'Jay' })).toHaveAttribute('aria-pressed', 'true')
      await expect(sheet.getByRole('button', { name: 'Add to-do' })).toBeDisabled()
      await write(todo, 'Fix shelf')
      await sheet.getByRole('button', { name: 'Add to-do' }).click()
      await add.click()
      await write(todo, 'Clean the bathroom')
      await pickDate(sheet.getByRole('button', { name: /^Due, / }), isoToday())
      await todo.press('Enter')

      /* The one with a date comes first. */
      await expect(list('Jay').getByRole('listitem')).toHaveText(['Clean the bathroomToday', 'Fix shelf'])
      await expect(summary('2 to do · 1 due today')).toBeVisible()
    },
  )

  await step('Groceries', 'Choose Groceries to add items. The sheet stays open, so you can add several.', async () => {
    await add.click()
    await lists.getByRole('button', { name: 'Groceries' }).click()
    await expect(sheet.getByRole('button', { name: /^Due, / })).toBeHidden()
    const item = sheet.getByLabel('Item', { exact: true })
    for (const name of ['Oat milk', 'Eggs', 'Rice']) {
      await write(item, name)
      await sheet.getByRole('button', { name: 'Add item' }).click()
    }
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(list('Groceries').getByRole('listitem')).toHaveText(['Oat milk', 'Eggs', 'Rice'])
    await expect(summary('3 to buy · 2 to do · 1 due today')).toBeVisible()
  })

  await step('One page', 'Groceries comes first, then a list each. Each one counts what is left on it.', async () => {
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Groceries · 3',
      'Mel · 0',
      'Jay · 2',
    ])
    await expect(list('Mel')).toContainText('Nothing to do')
    await expectFitsPhone(page)
  })

  await step('Tick off and undo', 'Tap the circle to tick a to-do off. Undo brings it back.', async () => {
    const done = page.getByRole('region', { name: 'Done today · 1' })
    await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
    await expect(done.getByRole('button', { name: 'Untick Fix shelf' })).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('button', { name: 'Tick off Fix shelf' })).toBeVisible()
    await expect(done).toBeHidden()
  })

  await step('Hand one over', 'Tap a to-do to change it, or move it to another list.', async () => {
    await page.getByRole('button', { name: 'Fix shelf', exact: true }).click()
    await page.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Mel' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(list('Mel').getByRole('listitem')).toHaveText(['Fix shelf'])
    await expect(list('Jay').getByRole('listitem')).toHaveCount(1)
    await expectFitsPhone(page)
  })

  await step(
    'Straight onto a list',
    'Tap Add beside a list’s name. That list is already chosen, and you can start typing.',
    async () => {
      await page.getByRole('button', { name: 'Add to Mel' }).click()
      await expect(lists.getByRole('button', { pressed: true })).toHaveText('Mel')
      await expect(todo).toBeFocused()
      await write(todo, 'Water the plants')
      await todo.press('Enter')
      await expect(list('Mel').getByRole('listitem')).toHaveText(['Fix shelf', 'Water the plants'])

      await page.getByRole('button', { name: 'Add to Groceries' }).click()
      const item = sheet.getByLabel('Item', { exact: true })
      await expect(item).toBeFocused()
      await write(item, 'Bread')
      await item.press('Enter')
      await sheet.getByRole('button', { name: 'Close' }).click()
      await expect(list('Groceries').getByRole('listitem')).toHaveText(['Oat milk', 'Eggs', 'Rice', 'Bread'])
    },
  )

  await step('Home', 'What is due today also shows on Home.', async () => {
    await tabs.getByRole('link', { name: 'Home' }).click()
    await expect(page.getByRole('region', { name: 'Due today' })).toContainText('Clean the bathroom')
  })
})

/** A Thursday morning. */
const THURSDAY = new Date('2027-01-14T10:20:00Z')

test('tick off what is due', async ({ page, step }) => {
  await page.clock.install({ time: THURSDAY })
  const todo = (title: string, due: string) => ({ id: title, list: 'jay', title, due, createdAt: 1 })
  const todos = [todo('Fix shelf', '2027-01-14'), todo('Post the parcel', '2027-01-13'), todo('Paint', '2027-01-20')]
  await openPhoneWith(page, { todos }, '/#/todos')
  const list = (name: string) => page.getByRole('region', { name, exact: true }).getByRole('listitem')

  await step('Late first', 'Each list starts with what is late, then what is due soonest.', async () => {
    await expect(page.getByText('3 to do · 2 due today', { exact: true })).toBeVisible()
    await expect(list('Jay')).toHaveText(['Post the parcel1 day late', 'Fix shelfToday', 'PaintWed 20 Jan'])
  })

  await step('Tick them off', 'The message with Undo goes away by itself.', async () => {
    await page.getByRole('button', { name: 'Tick off Post the parcel' }).click()
    await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
    await expect(page.getByText('1 to do', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    await page.clock.runFor(5000)
    await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden()
  })

  await step(
    'Untick',
    'What was finished today is at the bottom with its list’s name, and can be unticked.',
    async () => {
      const done = page.getByRole('region', { name: 'Done today · 2' })
      await expect(done.getByRole('listitem')).toHaveText(['Fix shelfJay', 'Post the parcelJay'])
      await page.getByRole('button', { name: 'Untick Fix shelf' }).click()
      await expect(page.getByRole('button', { name: 'Tick off Fix shelf' })).toBeVisible()
      /* A finished one still opens, to change or delete it. */
      await page.getByRole('button', { name: /^Post the parcel/ }).click()
      await page.getByRole('dialog', { name: 'Details' }).getByRole('button', { name: 'Close' }).click()
    },
  )

  await step(
    'Add straight after',
    'Open a sheet while the message shows and it moves above the sheet, clear of every field. Undo still works there.',
    async () => {
      const sheet = page.getByRole('dialog', { name: 'Add' })
      await page.getByRole('button', { name: 'Tick off Fix shelf' }).click()
      await page.getByRole('button', { name: 'Add to a list' }).click()
      /* The day is the field the message used to lie over: a tap there must open the days, not take the tick back. */
      await pickDate(sheet.getByRole('button', { name: /^Due, / }), '2027-01-15')
      await write(sheet.getByLabel('To-do', { exact: true }), 'Water the plants')
      /* Still ticked off, behind the sheet, where a screen reader doesn't look while the sheet is open. */
      await expect(page.getByRole('button', { name: 'Untick Fix shelf', includeHidden: true })).toBeAttached()
      await page.getByRole('button', { name: 'Undo' }).click()
      /* Taking the tick back leaves the sheet, and what was typed in it, alone. */
      await sheet.getByRole('button', { name: 'Add to-do' }).click()
      await expect(list('Jay')).toHaveText(['Fix shelfToday', 'Water the plantsTomorrow', 'PaintWed 20 Jan'])
    },
  )

  await step('Onto the Groceries list', 'Moved to Groceries it becomes an item, and loses its day.', async () => {
    await page.getByRole('button', { name: /^Paint/ }).click()
    await page.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Groceries' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(list('Groceries')).toHaveText(['Paint'])
  })
})

test('see what is late from any screen', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.install({ time: THURSDAY })
  const todo = (title: string, list: string, due: string) => ({ id: title, list, title, due, createdAt: 1 })
  const todos = [
    todo('Post the parcel', 'jay', '2027-01-12'),
    todo('Fix shelf', 'jay', '2027-01-14'),
    todo('Water the plants', 'mel', '2027-01-13'),
  ]
  await openPhoneWith(page, { todos })
  const tab = (name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true })

  await step(
    'A count on the tab',
    'To-dos shows how many of your own are late. What is due today isn’t late yet.',
    async () => {
      await expect(tab('To-dos, 1 late')).toHaveText('1To-dos')
      await tab('Calendar').click()
      await expect(tab('To-dos, 1 late')).toBeVisible()
      await expectFitsPhone(page)
    },
  )

  await step('Tick it off', 'The count goes once nothing of yours is late.', async () => {
    await tab('To-dos, 1 late').click()
    await page.getByRole('button', { name: 'Tick off Post the parcel' }).click()
    /* Mel still has one, which is counted on Mel's phone. */
    await expect(page.getByText('1 day late', { exact: true })).toBeVisible()
    await expect(tab('To-dos')).toHaveText('To-dos')
  })

  await step('The next day', 'Anything left from the day before is late, and the count is back.', async () => {
    await page.clock.fastForward('24:00:00')
    await expect(tab('To-dos, 1 late')).toBeVisible()
  })
})

test('change or delete a to-do', async ({ page, step }) => {
  await page.clock.setFixedTime(THURSDAY)
  const todos = [{ id: 'a', list: 'jay', title: 'Fix shelf', due: '2027-01-14', createdAt: 1 }]
  await openPhoneWith(page, { todos }, '/#/todos')
  const rows = page.getByRole('main').getByRole('listitem')
  const title = page.getByLabel('To-do', { exact: true })
  const save = page.getByRole('button', { name: 'Save' })
  const due = page.getByRole('button', { name: /^Due, / })

  await step('Change it', 'Tap it to give it another name or day.', async () => {
    await page.getByRole('button', { name: /^Fix shelf/ }).click()
    await write(title, 'Fix both shelves')
    await pickDate(due, '2027-01-15')
    await save.click()
    await expect(rows).toHaveText(['Fix both shelvesTomorrow'])
  })

  await step('No name, no date', 'Without a date it is due any time. A to-do always keeps a name.', async () => {
    await page.getByRole('button', { name: /^Fix both/ }).click()
    await title.fill(' ')
    await due.click()
    await page.getByRole('dialog', { name: 'Due' }).getByRole('button', { name: 'No date' }).click()
    await expect(due).toHaveText('No date')
    await save.click()
    await expect(rows).toHaveText(['Fix both shelves'])
  })

  await step('Changed your mind', 'Tap the cross to close the sheet. Nothing changes.', async () => {
    await page.getByRole('button', { name: /^Fix both/ }).click()
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(title).toBeHidden()
    await expect(rows).toHaveCount(1)
  })

  await step('Delete it', 'Undo brings it back.', async () => {
    await page.getByRole('button', { name: /^Fix both/ }).click()
    await page.getByRole('button', { name: 'Delete' }).click()
    await expect(rows).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveCount(1)
  })
})

test('clear a field', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(THURSDAY)
  const todos = [{ id: 'a', list: 'jay', title: 'Fix shelf', due: '2027-01-14', createdAt: 1 }]
  await openPhoneWith(page, { todos }, '/#/todos')
  const sheet = page.getByRole('dialog', { name: 'Details' })
  const title = sheet.getByLabel('To-do', { exact: true })
  const clearTitle = sheet.getByRole('button', { name: 'Clear To-do' })
  const due = sheet.getByRole('button', { name: /^Due, / })
  const clearDue = sheet.getByRole('button', { name: 'Clear Due' })

  await step(
    'Tap the cross',
    'A field with something in it has a cross. Tap it to empty the whole field.',
    async () => {
      await page.getByRole('button', { name: /^Fix shelf/ }).click()
      await clearTitle.click()
      await expect(title).toHaveValue('')
      await expect(clearTitle).toBeHidden()
    },
  )

  await step(
    'Type again',
    'The field is ready to type in, and the cross comes back with the first letter.',
    async () => {
      await expect(title).toBeFocused()
      await page.keyboard.type('P')
      await expect(clearTitle).toBeVisible()
      await page.keyboard.type('aint')
      await expectFitsPhone(page)
    },
  )

  await step('A date too', 'The cross takes a date off without opening the calendar.', async () => {
    await clearDue.click()
    await expect(due).toHaveText('No date')
    await expect(due).toBeFocused()
    await expect(clearDue).toBeHidden()
    await expect(page.getByRole('dialog', { name: 'Due' })).toBeHidden()
  })

  await step('Save it', 'Nothing is saved until you tap Save.', async () => {
    await expect(page.getByRole('button', { name: 'Tick off Fix shelf', includeHidden: true })).toBeAttached()
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('main').getByRole('listitem')).toHaveText(['Paint'])
  })
})

test('swipe a to-do to delete it', { tag: '@tutorial' }, async ({ page, step }) => {
  const todos = [
    { id: 'a', list: 'jay', title: 'Fix shelf', createdAt: 1 },
    { id: 'b', list: 'shopping', title: 'Eggs', createdAt: 1 },
  ]
  await openPhoneWith(page, { todos }, '/#/todos')
  const rows = page.getByRole('main').getByRole('listitem')
  const remove = page.getByRole('button', { name: 'Delete Eggs' })

  await step('Swipe left', 'Swipe anything on a list to the left to find its delete button.', async () => {
    await expect(remove).not.toBeInViewport()
    await swipeLeft(rows.filter({ hasText: 'Eggs' }))
    await expect(remove).toBeInViewport({ ratio: 1 })
    await expectFitsPhone(page)
  })

  await step('Delete it', 'Tap it and it goes. Undo brings it back.', async () => {
    await remove.click()
    await expect(rows).toHaveText(['Fix shelf'])
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(rows).toHaveText(['Eggs', 'Fix shelf'])
  })
})

test('put a to-do in the calendar', { tag: '@tutorial' }, async ({ page, step }) => {
  await page.clock.setFixedTime(THURSDAY)
  await openPhoneWith(page, {}, '/#/todos')
  const tab = (name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name })
  const rows = page.getByRole('main').getByRole('listitem')
  const sheet = page.getByRole('dialog', { name: 'Add' })
  const enter = sheet.getByRole('switch', { name: 'Enter into calendar?' })
  const allDay = page.getByRole('switch', { name: 'All day' })
  const due = sheet.getByRole('button', { name: /^Due, / })
  const time = page.getByRole('button', { name: /^Time, / })

  await step(
    'Enter into calendar?',
    'Switch it on when you add a to-do and it goes in the calendar too. It is for today until you pick a day.',
    async () => {
      await page.getByRole('button', { name: 'Add to a list' }).click()
      await write(sheet.getByLabel('To-do', { exact: true }), 'Collect the parcel')
      await expect(enter).toHaveAttribute('aria-checked', 'false')
      await expect(allDay).toBeHidden()
      await enter.click()
      await expect(due).toHaveText('Thursday 14 JanuaryToday')
      await expect(allDay).toHaveAttribute('aria-checked', 'true')
      /* Switched off again, the rest folds away and the to-do needs no day. */
      await enter.click()
      await expect(allDay).toBeHidden()
      await expect(due).toHaveText('No date')
      await enter.click()
    },
  )

  await step('At a time', 'It is all day unless you switch that off and say from when to when.', async () => {
    await pickDate(due, '2027-01-15')
    await allDay.click()
    await expect(time).toHaveAccessibleName('Time, 09:00 to 10:00')
    await pickTime(time, '14:00', 'Starts')
    await expect(sheet.getByRole('button', { name: 'Add to-do' })).toBeDisabled()
    await pickTime(time, '14:30', 'Ends')
    await expectFitsPhone(page)
    await sheet.getByRole('button', { name: 'Add to-do' }).click()
    await expect(rows).toHaveText(['Collect the parcelTomorrow, 14:00'])
  })

  await step('In the calendar', 'Change it there, and the to-do changes too.', async () => {
    await tab('Calendar').click()
    await page.getByRole('button', { name: 'Friday 15 January' }).click()
    await page.getByRole('button', { name: /^Collect the parcel\s*14:00 to 14:30 · Jay$/ }).click()
    await write(page.getByLabel('Plan', { exact: true }), 'Collect both parcels')
    await pickTime(time, '16:00', 'Ends')
    await pickTime(time, '15:00', 'Starts')
    await page.getByRole('button', { name: 'Save plan' }).click()
    await tab('To-dos').click()
    await expect(rows).toHaveText(['Collect both parcelsTomorrow, 15:00'])
  })

  await step('Or on the list', 'Change the to-do, and the calendar changes too.', async () => {
    await page.getByRole('button', { name: /^Collect both parcels/ }).click()
    await write(page.getByLabel('To-do', { exact: true }), 'Collect three parcels')
    await pickDate(page.getByRole('button', { name: /^Due, / }), '2027-01-14')
    await allDay.click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(rows).toHaveText(['Collect three parcelsToday'])
  })

  await step('Tick it off', 'The to-do is done, and the calendar keeps its plan.', async () => {
    await page.getByRole('button', { name: 'Tick off Collect three parcels' }).click()
    await expect(page.getByRole('region', { name: 'Done today · 1' })).toBeVisible()
    await tab('Calendar').click()
    await expect(page.getByRole('button', { name: /^Collect three parcels\s*All day$/ })).toBeVisible()
  })
})

test('a to-do that is in the calendar', async ({ page, step }) => {
  await page.clock.setFixedTime(THURSDAY)
  /* A to-do and its plan share an id. The plans have been changed in the calendar since the to-dos were saved. */
  const linked = (id: string, title: string, owner: string, rest: object = {}) => ({
    todo: { id, list: 'jay', title: `${title}, as it was`, due: '2027-01-12', createdAt: Number(id) },
    plan: { id, owner, title, date: '2027-01-14', start: 600 + Number(id), end: 660, google: 'open', ...rest },
  })
  const both = [
    linked('1', 'Parcel', 'jay'),
    linked('2', 'Viewing', 'both'),
    linked('3', 'Keys', 'jay'),
    linked('4', 'Allotment', 'jay', { google: 'locked' }),
  ]
  const saved = { todos: both.map(({ todo }) => todo), plans: both.map(({ plan }) => plan) }
  await openPhoneWith(page, saved, '/#/todos')
  const tab = (name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name })
  const list = (name: string) => page.getByRole('region', { name, exact: true }).getByRole('listitem')
  const lists = page.getByRole('group', { name: 'List' })
  const save = page.getByRole('button', { name: 'Save' })
  const onDay = (name: RegExp) => page.getByRole('main').getByRole('button', { name })

  await step('It always has a day', 'Its event needs one, so there is no choice of no date.', async () => {
    await expect(list('Jay')).toHaveText([
      'ParcelToday, 10:01',
      'ViewingToday, 10:02',
      'KeysToday, 10:03',
      'AllotmentToday, 10:04',
    ])
    /* The to-dos were saved with a day that has gone, but the calendar's day is the one that counts. */
    await expect(tab('To-dos')).toHaveAccessibleName('To-dos')
    await page.getByRole('button', { name: /^Parcel/ }).click()
    await expect(page.getByRole('button', { name: 'Clear Due' })).toBeHidden()
    await page.getByRole('button', { name: /^Due, / }).click()
    const days = page.getByRole('dialog', { name: 'Due' })
    await expect(days.getByRole('button', { name: 'Tomorrow' })).toBeVisible()
    await expect(days.getByRole('button', { name: 'No date' })).toBeHidden()
    await days.getByRole('button', { name: 'Close' }).click()
  })

  await step('Hand one over', 'Its event moves to the other person’s calendar, unless it is for both.', async () => {
    await lists.getByRole('button', { name: 'Mel' }).click()
    await save.click()
    await page.getByRole('button', { name: /^Viewing/ }).click()
    await lists.getByRole('button', { name: 'Mel' }).click()
    await save.click()
    await expect(list('Mel')).toHaveText(['ParcelToday, 10:01', 'ViewingToday, 10:02'])
    await tab('Calendar').click()
    await expect(onDay(/^Parcel\s*10:01 to 11:00/)).toContainText('10:01 to 11:00')
    await onDay(/^Parcel/).click()
    const who = page.getByRole('group', { name: 'Who' })
    await expect(who.getByRole('button', { pressed: true })).toHaveText('Mel')
    await page.getByRole('button', { name: 'Close' }).click()
    await onDay(/^Viewing/).click()
    await expect(who.getByRole('button', { pressed: true })).toHaveText('Both')
    await page.getByRole('button', { name: 'Close' }).click()
  })

  await step('Delete its event', 'The to-do stays as the event last said, and is an ordinary one.', async () => {
    await onDay(/^Parcel/).click()
    await page.getByRole('button', { name: 'Delete' }).click()
    await tab('To-dos').click()
    await expect(list('Mel')).toHaveText(['ParcelToday', 'ViewingToday, 10:02'])
  })

  await step('Onto the Groceries list', 'It leaves its event behind. Undo puts the two together again.', async () => {
    const toGroceries = async () => {
      await page.getByRole('button', { name: /^Keys/ }).click()
      await lists.getByRole('button', { name: 'Groceries' }).click()
      await save.click()
      await expect(list('Groceries')).toHaveText(['Keys'])
    }
    await toGroceries()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(list('Jay')).toHaveText(['KeysToday, 10:03', 'AllotmentToday, 10:04'])
    await toGroceries()
    /* Back on a list, it has nothing to do with the event any more. */
    await page.getByRole('button', { name: /^Keys/ }).click()
    await lists.getByRole('button', { name: 'Jay' }).click()
    await save.click()
    await expect(list('Jay')).toHaveText(['AllotmentToday, 10:04', 'Keys'])
  })

  await step(
    'Only Google can change it',
    'Nor can the to-do be changed here, but it can be ticked off or deleted.',
    async () => {
      await page.getByRole('button', { name: /^Allotment/ }).click()
      const sheet = page.getByRole('dialog', { name: 'Details' })
      await expect(sheet.getByText(/only be changed in Google Calendar/)).toBeVisible()
      await expect(save).toBeHidden()
      await sheet.getByRole('button', { name: 'Delete' }).click()
      await expect(list('Jay')).toHaveText(['Keys'])
    },
  )

  await step('The events stay', 'Nothing done to a to-do takes its event away.', async () => {
    await tab('Calendar').click()
    await expect(page.getByText('Thursday 14 January · 3 plans')).toBeVisible()
  })
})
