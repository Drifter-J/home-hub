import type { Meta, StoryObj } from '@storybook/react-vite'
import { FULL, given, LOCKED_PLAN, PLANS, REPEATING_PLAN, SYNCING } from '../../../.storybook/home'
import { onPage, tap } from '../../../.storybook/page'
import PhoneApp from '../PhoneApp'

/** Calendar as the phone shows it, tab bar included. */
const meta = {
  title: 'Calendar screen',
  component: PhoneApp,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => given({ hub: FULL, tab: 'calendar' }),
} satisfies Meta<typeof PhoneApp>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Today at midday: an all-day plan, one that is over, one under way, two that overlap with one of them not yet
 * accepted, and the line for now. With no online account, a note says plans stay in the hub.
 */
export const BusyDay: Story = {}

export const OtherPerson: Story = { globals: { person: '1' } }

export const EmptyDay: Story = { beforeEach: () => given({ tab: 'calendar' }) }

/** Another day of the week is chosen, so today keeps its ring and the way back is offered. */
export const AnotherDay: Story = {
  play: ({ canvas, userEvent }) => tap(userEvent, canvas.getByRole('button', { name: 'Thursday 31 December' })),
}

/** Four plans at once: two get a column each, and the rest are counted. */
export const TooManyAtOnce: Story = {
  beforeEach: () =>
    given({
      tab: 'calendar',
      hub: {
        plans: [
          ...PLANS,
          { id: 'call', owner: 'jaye', title: 'Call the bank', date: PLANS[0]?.date ?? '', start: 900, end: 960 },
          { id: 'nap', owner: 'meldee', title: 'Nap', date: PLANS[0]?.date ?? '', start: 915, end: 975 },
        ],
      },
    }),
}

/** With an account and Google Calendar syncing, there is no note under the day. */
export const SyncingWithGoogle: Story = {
  beforeEach: () =>
    given({
      tab: 'calendar',
      shared: true,
      google: SYNCING,
      hub: { plans: [...PLANS, LOCKED_PLAN, REPEATING_PLAN] },
    }),
}

/** With an account that hasn't connected Google Calendar yet, the note leads to Settings. */
export const GoogleNotConnected: Story = {
  beforeEach: () =>
    given({ tab: 'calendar', shared: true, google: { connected: false, ready: false }, hub: { plans: PLANS } }),
}

/** The + opens the sheet for a new plan, at the next hour. */
export const AddingAPlan: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Add a plan' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}
