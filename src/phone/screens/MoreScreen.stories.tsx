import type { Meta, StoryObj } from '@storybook/react-vite'
import { UNDONE } from '@/shared/data/store'
import { given, SYNCING } from '../../../.storybook/home'
import PhoneApp from '../PhoneApp'

/** Settings as the phone shows it, tab bar included. */
const meta = {
  title: 'Settings screen',
  component: PhoneApp,
  parameters: { layout: 'fullscreen' },
  beforeEach: () => given({ tab: 'more' }),
} satisfies Meta<typeof PhoneApp>
export default meta
type Story = StoryObj<typeof meta>

/** With no online account: who is using the phone is chosen here, and everything stays on it. */
export const OnThisDevice: Story = {}

export const OtherPerson: Story = { globals: { person: '1' } }

/** Signed in, Google Calendar syncing, and everything sent. */
export const SignedIn: Story = { beforeEach: () => given({ tab: 'more', shared: true, google: SYNCING }) }

/** Changes made offline: the Saving card counts them, and signing out says what would be lost. */
export const ChangesWaiting: Story = {
  beforeEach: () => given({ tab: 'more', shared: true, google: SYNCING, sync: { waiting: 2, heldUp: true } }),
}

/** The database refused a change, which was undone. */
export const SomethingNotSaved: Story = {
  beforeEach: () => given({ tab: 'more', shared: true, google: SYNCING, sync: { problem: UNDONE } }),
}

/** No times at all, so the wall stays off until someone touches it. */
export const NoWallTimes: Story = {
  beforeEach: () => given({ tab: 'more', hub: { settings: { wallTimes: [], wakeMinutes: 5 } } }),
}

/** A time that ends before it starts is said, and ignored by the wall. */
export const WallTimeEndsBeforeItStarts: Story = {
  beforeEach: () =>
    given({
      tab: 'more',
      hub: {
        settings: {
          wallTimes: [
            { from: 7 * 60 + 30, to: 9 * 60 },
            { from: 12 * 60, to: 13 * 60 },
            { from: 19 * 60, to: 17 * 60 + 30 },
          ],
          wakeMinutes: 30,
        },
      },
    }),
}
