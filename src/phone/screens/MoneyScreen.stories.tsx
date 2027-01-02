import type { Meta, StoryObj } from '@storybook/react-vite'
import { FULL, given, HOME_MONEY } from '../../../.storybook/home'
import { expect, waitFor, within } from 'storybook/test'
import { onPage, tap } from '../../../.storybook/page'
import PhoneApp from '../PhoneApp'

/** Money as the phone shows it, tab bar included. The wall never shows any of it. */
const meta = {
  title: 'Money screen',
  component: PhoneApp,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => given({ hub: FULL, tab: 'money' }),
} satisfies Meta<typeof PhoneApp>
export default meta
type Story = StoryObj<typeof meta>
type Play = NonNullable<Story['play']>

/** Add expense with a cost of 30 split by Amounts, this much of it the other person's, and no name yet. */
const addWithShare =
  (share: string): Play =>
  async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add expense' }))
    const page = onPage(canvasElement)
    await page.findByRole('dialog')
    await userEvent.type(page.getByLabelText('Cost in pounds'), '30')
    await userEvent.click(page.getByRole('button', { name: 'Amounts' }))
    await userEvent.type(page.getByLabelText(/ share in pounds$/), share)
  }

const openGroups: Play = async ({ canvas, canvasElement, userEvent }) => {
  await userEvent.click(canvas.getByRole('button', { name: /^Group, / }))
  await onPage(canvasElement).findByRole('dialog')
}

/** Opens the sheet of things done now and then, and answers what it holds. */
const openActions = async ({ canvas, canvasElement, userEvent }: Parameters<Play>[0]) => {
  await userEvent.click(canvas.getByRole('button', { name: 'More actions' }))
  return within(await onPage(canvasElement).findByRole('dialog', { name: 'More actions' }))
}

/** Shows the search card, as a finger would: the sheet hands the focus back to its button, and no ring stays there. */
const openSearch: Play = async (context) => {
  const actions = await openActions(context)
  await context.userEvent.click(actions.getByRole('button', { name: 'Search and filter' }))
  const more = context.canvas.getByRole('button', { name: 'More actions' })
  await waitFor(() => expect(more).toHaveFocus())
  more.blur()
}

/** Home's costs over two months: paid by each, split each way, and one payment back. You owe, so the balance is in
 *  your colour. */
export const Home: Story = {}

export const OtherPerson: Story = { globals: { person: '1' } }

export const NoExpenses: Story = { beforeEach: () => given({ tab: 'money' }) }

const settledUp = () =>
  given({
    tab: 'money',
    hub: {
      money: HOME_MONEY.slice(0, 1).flatMap((entry) => [
        entry,
        { kind: 'payment', id: 'back', date: entry.date, from: 'mel', pence: 3210, currency: 'GBP', createdAt: 1 },
      ]),
    },
  })

/** Everything paid back. A payment can still be recorded. */
export const SettledUp: Story = { beforeEach: settledUp }

/** Before Money has been fetched for the first time, with an online account. */
export const FirstFetch: Story = { beforeEach: () => given({ tab: 'money', shared: true, moneyKnown: false }) }

/** What is done now and then is out of the way until it is asked for. */
export const MoreActions: Story = {
  play: async (context) => {
    await openActions(context)
  },
}

/** With no expenses there is nothing to search or export. A payment can still be recorded. */
export const MoreActionsWithNoExpenses: Story = { ...NoExpenses, ...MoreActions }

/** The search card, as it opens above the expenses. */
export const SearchAndFilter: Story = { play: openSearch }

/** The search found nothing. */
export const NothingMatches: Story = {
  play: async (context) => {
    await openSearch(context)
    await context.userEvent.type(context.canvas.getByLabelText('Search by name'), 'Piano')
  },
}

/** Only what the other person added. */
export const AddedByTheOther: Story = {
  play: async (context) => {
    await openSearch(context)
    await tap(context.userEvent, context.canvas.getByRole('button', { name: 'Person 1' }))
  },
}

/** Every group with its own balance, and a tick by the one on screen. */
export const Groups: Story = { play: openGroups }

/** A trip with costs in two currencies: a balance for each, never added together. */
export const TripGroup: Story = {
  play: async (context) => {
    await openGroups(context)
    await context.userEvent.click(onPage(context.canvasElement).getByRole('button', { name: /^Lisbon trip/ }))
    /* The sheet hands the focus back to the button that opened it. A finger leaves no ring there. */
    const group = context.canvas.getByRole('button', { name: 'Group, Lisbon trip' })
    await waitFor(() => expect(group).toHaveFocus())
    group.blur()
  },
}

export const AddingAnExpense: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add expense' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** The share fits the cost. With no name yet it can't be saved, and nothing is marked as wrong. */
export const ShareBeforeTheName: Story = { play: addWithShare('25') }

export const ShareMoreThanTheCost: Story = { play: addWithShare('31') }

/** The share can't be read as an amount, so the form asks for one. */
export const ShareNotAnAmount: Story = { play: addWithShare('4.125') }

/** A tap on an expense says who paid, how it was split and who added it. What the other person owes you is
 *  in their colour. */
export const ExpenseDetails: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Window cleaner/ }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** One the other person paid for, so what you owe is in your colour. */
export const ExpenseYouOwe: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Electricity/ }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

export const PaymentDetails: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Person 1 paid Person 2/ }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

const settleUp: Play = async (context) => {
  const actions = await openActions(context)
  await context.userEvent.click(actions.getByRole('button', { name: 'Settle up' }))
  await onPage(context.canvasElement).findByRole('dialog', { name: 'Record a payment' })
}

/** It starts as whoever owes paying all of it back. */
export const SettlingUp: Story = { play: settleUp }

/** A payment from the person who is owed adds to what is owed, so no amount is filled in. */
export const PayingTheOtherWay: Story = {
  play: async (context) => {
    await settleUp(context)
    const sheet = within(onPage(context.canvasElement).getByRole('dialog', { name: 'Record a payment' }))
    await tap(context.userEvent, sheet.getByRole('button', { name: 'Person 1' }))
  },
}

/** With nothing owed it starts as you paying, and the amount is yours to type. */
export const PayingWithNothingOwed: Story = { beforeEach: settledUp, play: settleUp }
