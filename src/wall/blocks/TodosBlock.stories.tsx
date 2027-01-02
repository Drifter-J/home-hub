import type { Meta, StoryObj } from '@storybook/react-vite'
import { FULL_LISTS, LONG_LISTS, LONG_WORD_TODOS, NOW, TODOS, UNEVEN_LISTS } from '../../../.storybook/home'
import { TOP_ROW, TOP_ROW_WITH_NO_QUOTE, WallPart } from '../../../.storybook/wallPart'
import { TodosBlock } from './TodosBlock'

/** The wall's to-dos, in the 300px column beside the calendar. */
const meta = {
  title: 'Wall to-dos',
  component: TodosBlock,
  tags: ['wall-part'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
  args: { now: NOW, todos: TODOS },
  decorators: [
    (Story, { parameters }) => (
      <WallPart height={parameters.noQuote ? TOP_ROW_WITH_NO_QUOTE : TOP_ROW} width={300}>
        {Story()}
      </WallPart>
    ),
  ],
} satisfies Meta<typeof TodosBlock>
export default meta
type Story = StoryObj<typeof meta>

/** Late, due today, due later, undated and finished today, with room for all of them. */
export const Filled: Story = {}

export const Empty: Story = { args: { todos: [] } }

/** A title that is one long word is broken where the line ends, and stops after two lines like any other. */
export const LongWord: Story = { args: { todos: LONG_WORD_TODOS } }

/** More on every list than there is room for. They take turns, so none shows more than one to-do above another. */
export const LongLists: Story = { args: { todos: LONG_LISTS } }

/** The same on a day with no quote, when the card is 228px taller and shows more of each. */
export const LongListsWithNoQuote: Story = { args: { todos: LONG_LISTS }, parameters: { noQuote: true } }

/** Two short lists show all they have, and the long one takes the room they leave. */
export const UnevenLists: Story = { args: { todos: UNEVEN_LISTS } }

/** The same on a day with no quote. */
export const UnevenListsWithNoQuote: Story = { args: { todos: UNEVEN_LISTS }, parameters: { noQuote: true } }

/**
 * The tallest to-dos there can be, in the card at its shortest, which is on a wall with a quote: three in every
 * list, all late, and no room for a fourth. The third in each list keeps its title to one line, so the last of them still fits.
 */
export const FullLists: Story = { args: { todos: FULL_LISTS } }

/** The same on a day with no quote, when the card is 228px taller: every title has its two lines, and there is room for one more. */
export const FullListsWithNoQuote: Story = { args: { todos: FULL_LISTS }, parameters: { noQuote: true } }
