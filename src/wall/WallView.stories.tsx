import type { Meta, StoryObj } from '@storybook/react-vite'
import { mocked } from 'storybook/test'
import { useTrains } from '@/shared/live/hooks'
import type { TrainBoard } from '@/shared/live/hooks'
import {
  DELAYED,
  ENDED,
  forecast,
  FULL,
  given,
  koreanPlansFrom,
  koreanTodosFrom,
  LONG_QUOTE,
  MEDIUM_QUOTE,
  NOW,
  plansFrom,
  QUOTE,
  RAINY,
  STOPPED,
  todosFrom,
} from '../../.storybook/home'
import { WallView } from './WallView'

/** The whole wall at the size it is drawn, 1080 by 1920. It never shows Money. */
const meta = {
  title: 'Wall',
  component: WallView,
  tags: ['wall'],
  args: { now: NOW },
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
} satisfies Meta<typeof WallView>
export default meta
type Story = StoryObj<typeof meta>

/** Midday on a full day, with every card showing. */
export const FullDay: Story = { beforeEach: () => given({ hub: FULL, quote: QUOTE }) }

/** With no quote for today its card is left out, and the calendar takes the room. */
export const NoQuote: Story = { beforeEach: () => given({ hub: FULL }) }

/** Nothing planned and nothing to do. */
export const NothingOn: Story = { beforeEach: () => given({ quote: QUOTE }) }

/** Rain from midday and one line a little late, which is orange. The quote is long enough to go down a size. */
export const RainAndDelays: Story = {
  beforeEach: () => given({ hub: FULL, weather: RAINY, trains: DELAYED, quote: MEDIUM_QUOTE }),
}

/** No trains from one station, which is red, with the other station suggested. The quote is the longest there can be. */
export const NoService: Story = {
  beforeEach: () => given({ hub: FULL, trains: STOPPED, quote: LONG_QUOTE }),
}

/** Neither the weather nor the trains have anything recent enough to show. */
export const NothingLive: Story = {
  beforeEach: () => given({ hub: FULL, weather: 'failed', trains: 'failed', quote: QUOTE }),
}

const LATE = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 22, 40)

/** Late in the evening: the day's plans are over, the line for now has left the hours, and the trains have stopped. */
export const LateEvening: Story = {
  args: { now: LATE },
  beforeEach: () => given({ hub: FULL, now: LATE, trains: ENDED, quote: QUOTE }),
}

/** In 2027 the dotted scenes play at the top of the calendar. With Reduce Motion they stand still, as in the picture. */
const IN_2027 = new Date(2027, 0, 14, 10, 20)
export const WithDottedScenes: Story = {
  args: { now: IN_2027 },
  beforeEach: () =>
    given({
      hub: { plans: plansFrom(IN_2027), todos: todosFrom(IN_2027) },
      now: IN_2027,
      weather: forecast(undefined, IN_2027),
      quote: QUOTE,
    }),
}

/** Korean plans and to-dos on the fullest wall, where an hour on the calendar is at its shortest. */
export const KoreanTitles: Story = {
  args: { now: IN_2027 },
  beforeEach: () =>
    given({
      hub: { plans: koreanPlansFrom(IN_2027), todos: koreanTodosFrom(IN_2027) },
      now: IN_2027,
      weather: forecast(undefined, IN_2027),
      quote: QUOTE,
    }),
}

/** A card that broke says so in its own place, and the rest carry on. */
export const ACardHitAProblem: Story = {
  beforeEach: () => {
    given({ hub: FULL, quote: QUOTE })
    /* A board with no trains in it at all, which the card can't draw. */
    mocked(useTrains).mockReturnValue({ value: { status: {} } as TrainBoard, at: NOW.getTime(), failed: false })
  },
}
