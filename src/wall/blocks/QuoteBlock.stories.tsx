import type { Meta, StoryObj } from '@storybook/react-vite'
import { given, LONG_QUOTE, LONG_WORD, MEDIUM_QUOTE, NOW, QUOTE } from '../../../.storybook/home'
import { WallPart } from '../../../.storybook/wallPart'
import { QuoteBlock } from './QuoteBlock'

/**
 * The quote of the day, always with its credit. Its size follows its length, so the longest still fits the card.
 * With no quote it draws nothing: the Wall's "No Quote" story shows the calendar taking the room.
 */
const meta = {
  title: 'Wall quote',
  component: QuoteBlock,
  tags: ['wall-part'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
  args: { now: NOW },
  decorators: [(Story) => <WallPart>{Story()}</WallPart>],
} satisfies Meta<typeof QuoteBlock>
export default meta
type Story = StoryObj<typeof meta>

/** 75 characters or fewer: two lines at 38px. */
export const Short: Story = { beforeEach: () => given({ quote: QUOTE }) }

/** 76 to 90 characters: two lines at 30px. */
export const Medium: Story = { beforeEach: () => given({ quote: MEDIUM_QUOTE }) }

/** 91 to 110 characters, the longest the server sends: three lines at 26px. */
export const Long: Story = { beforeEach: () => given({ quote: LONG_QUOTE }) }

/** A quote and an author that are each one long word: the quote is broken at the line's end, the author cut short. */
export const LongWord: Story = { beforeEach: () => given({ quote: { quote: LONG_WORD, author: LONG_WORD } }) }
