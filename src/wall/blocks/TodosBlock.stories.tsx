import type { Meta, StoryObj } from '@storybook/react-vite'
import { FULL_LISTS, LONG_WORD_TODOS, NOW, TODOS } from '../../../.storybook/home'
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

/** Late, due today, due later, undated, finished today, and a list with more than the three it shows. */
export const Filled: Story = {}

export const Empty: Story = { args: { todos: [] } }

/** A title that is one long word is broken where the line ends, and stops after two lines like any other. */
export const LongWord: Story = { args: { todos: LONG_WORD_TODOS } }

/**
 * As much as the card is ever asked to hold, at its shortest, which is beside a wall with a quote: three to-dos in
 * every list, all late. The third in each list keeps its title to one line, so the last of them still fits.
 */
export const FullLists: Story = { args: { todos: FULL_LISTS } }

/** The same on a day with no quote, when the card is 228px taller: every title has its two lines. */
export const FullListsWithNoQuote: Story = { args: { todos: FULL_LISTS }, parameters: { noQuote: true } }
