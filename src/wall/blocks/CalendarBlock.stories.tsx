import type { Meta, StoryObj } from '@storybook/react-vite'
import { day, LONG_WORD_PLANS, NOW, PLANS, TENTATIVE_PLANS } from '../../../.storybook/home'
import { TOP_ROW, WallPart } from '../../../.storybook/wallPart'
import { CalendarBlock } from './CalendarBlock'

/** The wall's calendar: three days by the hour, then the four after them as lists. */
const meta = {
  title: 'Wall calendar',
  component: CalendarBlock,
  tags: ['wall-part'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
  args: { now: NOW, plans: PLANS },
  decorators: [
    (Story) => (
      <WallPart height={TOP_ROW} width={656}>
        <section className="card calendar" aria-label="Calendar">
          {Story()}
        </section>
      </WallPart>
    ),
  ],
} satisfies Meta<typeof CalendarBlock>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Midday: a plan that is over, one under way, two side by side with one not yet accepted, all-day plans in a row
 * of their own, and a listed day with more than the three it shows.
 */
export const BusyDays: Story = {}

/** With nothing all day, that row is left out. */
export const NoPlans: Story = { args: { plans: [] } }

/** Four plans at once: two get a column each, and the rest are counted. */
export const TooManyAtOnce: Story = {
  args: {
    plans: [
      ...PLANS,
      { id: 'call', owner: 'jaye', title: 'Call the bank', date: day(0), start: 15 * 60, end: 16 * 60 },
      { id: 'nap', owner: 'meldee', title: 'Nap', date: day(0), start: 15 * 60 + 15, end: 16 * 60 + 15 },
    ],
  },
}

/** Before the first hour on the grid, so there is no line for now. */
export const EarlyMorning: Story = {
  args: { now: new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 5, 30) },
}

/** A title that is one long word stays in its box, wherever the calendar writes it. */
export const LongWords: Story = { args: { plans: LONG_WORD_PLANS } }

/** Not yet accepted, in the narrow columns: the question mark after the time is always in view. */
export const TentativeInNarrowColumns: Story = { args: { plans: TENTATIVE_PLANS } }
