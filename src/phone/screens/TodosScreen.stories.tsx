import type { Meta, StoryObj } from '@storybook/react-vite'
import { FULL, given } from '../../../.storybook/home'
import { onPage } from '../../../.storybook/page'
import PhoneApp from '../PhoneApp'

/** To-dos as the phone shows it, tab bar included. */
const meta = {
  title: 'To-dos screen',
  component: PhoneApp,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => given({ hub: FULL, tab: 'todos' }),
} satisfies Meta<typeof PhoneApp>
export default meta
type Story = StoryObj<typeof meta>

/** Every list with something on it: late, due today, due later, a long one that wraps, and one finished today. */
export const Filled: Story = {}

export const OtherPerson: Story = { globals: { person: '1' } }

export const Empty: Story = { beforeEach: () => given({ tab: 'todos' }) }

/** The + adds to your own list first, with a date. */
export const Adding: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add to a list' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** The Groceries list holds items, which have no date. */
export const AddingToShopping: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add to a list' }))
    const sheet = onPage(canvasElement)
    await userEvent.click(await sheet.findByRole('button', { name: 'Groceries' }))
    await userEvent.type(sheet.getByLabelText('Item'), 'Olive oil')
  },
}

/** A tap on a to-do opens it, to change or delete. */
export const Details: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Book the boiler service/ }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** Ticked off: it is crossed out under Done today, and the bar over the tabs offers Undo. */
export const TickedOff: Story = {
  play: ({ canvas, userEvent }) => userEvent.click(canvas.getByRole('button', { name: 'Tick off Oat milk' })),
}

/** Ticked off, then the + straight away: the bar moves above the sheet, clear of its fields, and still offers Undo. */
export const AddingAfterTickingOff: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Tick off Oat milk' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Add to a list' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}
