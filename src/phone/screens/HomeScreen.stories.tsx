import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  BADLY_DELAYED,
  DELAYED,
  ENDED,
  FULL,
  given,
  IN_CALENDAR,
  LATE_TODOS,
  RAINY,
  STOPPED,
  WARM,
} from '../../../.storybook/home'
import PhoneApp from '../PhoneApp'

/** Home as the phone shows it, tab bar included. */
const meta = { title: 'Home screen', component: PhoneApp, parameters: { layout: 'fullscreen' } } satisfies Meta<
  typeof PhoneApp
>
export default meta
type Story = StoryObj<typeof meta>

/** Midday on a full day: one plan under way, more to come, and to-dos due. */
export const FullDay: Story = { beforeEach: () => given({ hub: FULL }) }

/** The same day on the other phone, which takes the other person's colour. */
export const OtherPerson: Story = { ...FullDay, globals: { person: '1' } }

/** A to-do that is in the calendar says its time as well as its day, unless it is late. */
export const DueAtATime: Story = { beforeEach: () => given({ hub: IN_CALENDAR }) }

export const NothingOn: Story = {}

/** Your own late to-dos are counted on the To-dos tab, from any screen. Home lists both people's. */
export const LateTodos: Story = { beforeEach: () => given({ hub: { todos: LATE_TODOS } }) }

/** Before the weather and trains have answered for the first time. */
export const Loading: Story = { beforeEach: () => given({ hub: FULL, weather: 'loading', trains: 'loading' }) }

/** Neither has answered, and there is nothing recent enough to show instead. */
export const NothingLive: Story = { beforeEach: () => given({ hub: FULL, weather: 'failed', trains: 'failed' }) }

/** Rain on the way, and one line a little late: orange is for trains only. */
export const RainAndDelays: Story = { beforeEach: () => given({ hub: FULL, weather: RAINY, trains: DELAYED }) }

/** A warm day, and a line with a serious fault that still has trains: red is for trains only. */
export const WarmAndSevereDelays: Story = {
  beforeEach: () => given({ hub: FULL, weather: WARM, trains: BADLY_DELAYED }),
}

/** No trains from one station, with the reason TfL gives. */
export const NoService: Story = { beforeEach: () => given({ hub: FULL, trains: STOPPED }) }

export const TrainsEnded: Story = { beforeEach: () => given({ hub: FULL, trains: ENDED }) }

/** Google Calendar needs something done, so a card at the top says what and leads to Settings. */
export const GoogleNeedsALook: Story = {
  beforeEach: () => given({ hub: FULL, shared: true, google: { connected: true, ready: true, problem: 'signed_out' } }),
}
