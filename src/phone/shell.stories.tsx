import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../.storybook/focused'
import { Toast } from './shell'

const nothing = () => {}

const meta = { title: 'Toast', component: Toast, args: { text: 'Expense added' } } satisfies Meta<typeof Toast>
export default meta
type Story = StoryObj<typeof meta>

/** Something that worked has a tick in the signed-in person's colour. */
export const Done: Story = { args: { text: 'Google Calendar is syncing' } }

/** A change that can be taken back offers Undo for five seconds. */
export const DoneWithUndo: Story = { args: { onUndo: nothing } }

/** Something that didn't happen has a red warning mark, and never an Undo. */
export const Failed: Story = { args: { text: 'Couldn’t save on this phone', told: 'failed' } }

/** Long words wrap, and the mark and Undo stay in the middle. */
export const LongMessage: Story = {
  args: { text: 'Payment recorded and shared with the other phone', onUndo: nothing },
}

export const Focused: Story = {
  args: { onUndo: nothing },
  play: ({ canvas }) => focused(canvas.getByRole('button', { name: 'Undo' })),
}
