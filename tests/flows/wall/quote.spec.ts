import { signInWall, SHARED_URL } from '../account.ts'
import { expect, spillingCards, test } from '../flow.ts'
import { serveLive } from '../live.ts'

/* The quote comes from a server function that only answers an account, so these use the pretend one. */
test.use({ baseURL: SHARED_URL })

const NOW = new Date('2027-01-14T10:20:00Z')
/** As long as the server ever sends: 110 characters. */
const LONGEST =
  'Twenty years from now you will be more disappointed by the things that you did not do than by the ones you did'

test('the wall shows a quote of the day', { tag: '@tutorial' }, async ({ page, context, step }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  await signInWall(context, { quote: 'Well done is better than well said.', author: 'Benjamin Franklin' })
  const quote = page.getByRole('region', { name: 'Quote' })

  await step('Quote of the day', 'A short quote at the bottom of the wall, new every day.', async () => {
    await page.goto('/wall?on=always&rotate=0')
    await expect(quote.getByText('Well done is better than well said.')).toBeVisible()
    await expect(quote.getByText('Benjamin Franklin')).toBeVisible()
    await expect(quote.getByText('Quotes by API Ninjas')).toBeVisible()
  })

  await step('In line with the rest', 'It sits under the trains, the same height as the cards above it.', async () => {
    const cards = [page.getByRole('region', { name: 'Weather' }), page.getByRole('region', { name: 'Trains' }), quote]
    for (const card of cards) expect((await card.boundingBox())?.height).toBe(200)
    await expect(page.getByRole('region', { name: 'Calendar' }).getByRole('img', { name: 'Now, 10:20' })).toBeVisible()
    expect(await spillingCards(page)).toEqual([])
  })
})

test('the longest quote still fits its card', async ({ page, context }) => {
  expect([...LONGEST]).toHaveLength(110)
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  await signInWall(context, { quote: LONGEST, author: 'Unknown' })
  await page.goto('/wall?on=always&rotate=0')

  const quote = page.getByRole('region', { name: 'Quote' })
  const words = quote.getByText(LONGEST)
  await expect(words).toBeVisible()
  await expect(quote.getByText('Quotes by API Ninjas')).toBeVisible()
  expect((await quote.boundingBox())?.height).toBe(200)
  /* Every line of it shows: nothing is cut off, in the quote or in the card around it. */
  expect(await words.evaluate((text) => text.scrollHeight <= text.clientHeight + 1)).toBe(true)
  expect(await spillingCards(page)).toEqual([])
})

test('a wall with no quote to show has no card for one', async ({ page, context }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  await signInWall(context, null)
  await page.goto('/wall?on=always&rotate=0')

  await expect(page.getByRole('region', { name: 'Trains' })).toContainText('East Acton · Central')
  await expect(page.getByRole('region', { name: 'Quote' })).toHaveCount(0)
  await expect(page.locator('.wall')).not.toContainText('Quotes by API Ninjas')
  /* The calendar has the room the card would have taken. */
  expect((await page.getByRole('region', { name: 'Calendar' }).boundingBox())?.height).toBeGreaterThan(1250)
})

test('the to-dos take the room a quote leaves', async ({ page, context }) => {
  await context.clock.install({ time: NOW })
  await serveLive(context, 'working', NOW)
  await signInWall(context, { quote: 'Well done is better than well said.', author: 'Benjamin Franklin' })
  const items = Array.from({ length: 40 }, (_, i) => ({
    id: `item-${i}`,
    list: 'shopping',
    title: `Thing ${i + 1}`,
    due: null,
    done_at: null,
    created_at: new Date(NOW.getTime() + i).toISOString(),
  }))
  await context.route('**/rest/v1/todos?*', (route) =>
    route.fulfill({ json: items, headers: { 'access-control-allow-origin': '*' } }),
  )
  await page.goto('/wall?on=always&rotate=0')

  const quote = page.getByRole('region', { name: 'Quote' })
  const todos = page.getByRole('region', { name: 'To-dos' })
  await expect(quote).toBeVisible()
  await expect(todos.getByRole('listitem')).toHaveCount(17)
  await expect(todos.getByText('+23 more')).toBeVisible()
  expect(await spillingCards(page)).toEqual([])

  /* Just after midnight yesterday's quote goes, and today's isn't asked for yet. */
  await page.clock.fastForward('13:40:15')
  await expect(quote).toHaveCount(0)
  await expect(todos.getByRole('listitem')).toHaveCount(22)
  await expect(todos.getByText('+18 more')).toBeVisible()
  expect(await spillingCards(page)).toEqual([])
})
