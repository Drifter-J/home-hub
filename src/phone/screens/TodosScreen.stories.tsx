import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { FULL, given, IN_CALENDAR, LATE_TODOS } from '../../../.storybook/home'
import { onPage, tap } from '../../../.storybook/page'
import { withKeyboard } from '../../../.storybook/keyboard'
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

/** Late ones have a clock and their list's colour. The To-dos tab counts your own, here two, and not what is due today. */
export const Late: Story = { beforeEach: () => given({ hub: { todos: LATE_TODOS }, tab: 'todos' }) }

export const Empty: Story = { beforeEach: () => given({ tab: 'todos' }) }

/** Held by its grip and dragged down: it is lifted out of the card, and the one it has passed has moved up. */
export const Reordering: Story = {
  play: async ({ canvas, userEvent }) => {
    const grip = canvas.getByRole('button', { name: /^Move Renew the railcard/ })
    const { top } = grip.getBoundingClientRect()
    await userEvent.pointer([
      { target: grip, keys: '[MouseLeft>]', coords: { clientY: top } },
      { coords: { clientY: top + 40 } },
    ])
    /* A finger shows no focus ring. */
    grip.blur()
    await waitFor(() => expect(canvas.getByText('Book the boiler service').closest('li')?.style.transform).toMatch(/-/))
  },
}

/** The + adds to your own list first, with a date. */
export const Adding: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add to a list' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** Add beside a list's name: that list is chosen, and its field is ready for typing. */
export const AddingBesideAList: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add to Person 1' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** With the phone's keyboard up, the sheet sits on top of it, fits the room left and is scrolled to the field. */
export const AddingWithKeyboard: Story = {
  beforeEach: () => {
    given({ tab: 'todos' })
    return withKeyboard()
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add to Person 1' }))
    await userEvent.type(await onPage(canvasElement).findByLabelText('To-do'), 'Collect the parcel')
  },
}

/** Switched on, it has a day, and is all day until it is given a time. */
export const AddingToCalendar: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add to a list' }))
    const sheet = onPage(canvasElement)
    await userEvent.type(await sheet.findByLabelText('To-do'), 'Collect the parcel')
    await tap(userEvent, sheet.getByRole('switch', { name: 'Enter into calendar?' }))
  },
}

/** With All day switched off, the time opens under it. */
export const AddingToCalendarAtATime: Story = {
  play: async (context) => {
    await AddingToCalendar.play?.(context)
    await tap(context.userEvent, onPage(context.canvasElement).getByRole('switch', { name: 'All day' }))
  },
}

/** To-dos that are in the calendar say their time after their day, unless they are late. */
export const InCalendar: Story = { beforeEach: () => given({ hub: IN_CALENDAR, tab: 'todos' }) }

/** One that is in the calendar can be given another time here, and always has a day. */
export const DetailsInCalendar: Story = {
  ...InCalendar,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Collect the parcel/ }))
    await onPage(canvasElement).findByRole('dialog')
  },
}

/** Its event can only be changed in Google Calendar, so here it can only be deleted. */
export const DetailsLocked: Story = {
  ...InCalendar,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^View the allotment/ }))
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
