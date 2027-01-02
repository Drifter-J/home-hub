import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../.storybook/focused'
import { DragHandle } from './DragHandle'

/** The grip at the end of a to-do's row. What a row looks like while it is held is with the To-dos screen. */
const meta = {
  title: 'Drag handle',
  component: DragHandle,
  args: { name: 'Oat milk', place: 1, count: 4, onMove: () => {} },
} satisfies Meta<typeof DragHandle>
export default meta
type Story = StoryObj<typeof meta>

export const AtRest: Story = {}

export const Focused: Story = { play: ({ canvas }) => focused(canvas.getByRole('button')) }
