import type { Meta, StoryObj } from '@storybook/react-vite'
import { BADLY_DELAYED, DELAYED, ENDED, LONG_WORD, NOW, RUNNING, STOPPED } from '../../../.storybook/home'
import { WallPart } from '../../../.storybook/wallPart'
import type { TrainBoard } from '@/shared/live/hooks'
import { TrainsBlock } from './TrainsBlock'

const board = (value: TrainBoard) => ({ value, at: NOW.getTime(), failed: false })

/** Orange and red are for trains only: a line that is a little late, and one with a serious fault. */
const meta = {
  title: 'Wall trains',
  component: TrainsBlock,
  tags: ['wall-part'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
  args: { now: NOW, board: board(RUNNING) },
  decorators: [(Story) => <WallPart>{Story()}</WallPart>],
} satisfies Meta<typeof TrainsBlock>
export default meta
type Story = StoryObj<typeof meta>

export const GoodService: Story = {}

export const MinorDelays: Story = { args: { board: board(DELAYED) } }

/** A serious fault, with trains still running. */
export const SevereDelays: Story = { args: { board: board(BADLY_DELAYED) } }

/** The same fault on the line with the longer names, which leaves the least room for a status. It is still shown whole. */
export const SevereDelaysOnBothLines: Story = {
  args: {
    board: board({
      ...RUNNING,
      status: { central: BADLY_DELAYED.status.central, mildmay: BADLY_DELAYED.status.central },
    }),
  },
}

/** TfL's longer statuses are shown whole too: the station's name gives way, and the flag still says which line it is. */
export const LongStatus: Story = {
  args: {
    board: board({
      ...RUNNING,
      status: {
        central: { level: 'severe', text: 'Part suspended', reason: '' },
        mildmay: { level: 'severe', text: 'Change of frequency', reason: '' },
      },
    }),
  },
}

/** No trains from one station: why, and the next train from the other. */
export const NoService: Story = { args: { board: board(STOPPED) } }

/** Neither station has trains, so there is no other to suggest. One line gave no reason. */
export const NoServiceAnywhere: Story = {
  args: {
    board: board({
      trains: { central: [], mildmay: [] },
      status: {
        central: STOPPED.status.central,
        mildmay: { level: 'severe', text: 'Suspended', reason: '' },
      },
    }),
  },
}

/** A reason, a status and a destination that are each one long word stay in their half of the card. */
export const LongWords: Story = {
  args: {
    board: board({
      trains: { central: [], mildmay: [{ seconds: 240, minutes: 4, to: LONG_WORD }] },
      status: {
        central: { level: 'severe', text: 'Suspended', reason: LONG_WORD },
        mildmay: { level: 'minor', text: LONG_WORD, reason: LONG_WORD },
      },
    }),
  },
}

export const ServiceEnded: Story = { args: { board: board(ENDED) } }

/** Running well, with nothing listed for one station, and no status at all for the other. */
export const NoTrainsListed: Story = {
  args: {
    board: board({
      trains: { central: [], mildmay: RUNNING.trains.mildmay },
      status: { central: RUNNING.status.central },
    }),
  },
}

/** Times over two minutes old are hidden instead of shown wrong. */
export const Paused: Story = { args: { board: { value: null, at: 0, failed: true } } }
