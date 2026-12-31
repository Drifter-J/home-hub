import type { Meta, StoryObj } from '@storybook/react-vite'
import { NOW, TODOS } from '../../../.storybook/home'
import { TOP_ROW, WallPart } from '../../../.storybook/wallPart'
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
    (Story) => (
      <WallPart height={TOP_ROW} width={300}>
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
