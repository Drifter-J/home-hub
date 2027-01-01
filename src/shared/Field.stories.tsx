import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { inputClass } from '@/phone/styles'
import { focused } from '../../.storybook/focused'
import { TextField } from './Field'

function Example({ first = '' }: { first?: string }) {
  const [value, setValue] = useState(first)
  return <TextField label="What for" className={inputClass} value={value} onChange={setValue} placeholder="Groceries" />
}

/** A field to type in. While it holds something, a cross at its right empties it. */
const meta = { title: 'Text field', component: Example } satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
export const Filled: Story = { args: { first: 'Cinema tickets' } }
/** Words too long for the field stop before the cross. */
export const LongWords: Story = { args: { first: 'A present for the neighbours who looked after the plants' } }
export const Focused: Story = { ...Filled, play: ({ canvas }) => focused(canvas.getByLabelText('What for')) }
export const FocusedCross: Story = {
  ...Filled,
  play: ({ canvas }) => focused(canvas.getByRole('button', { name: 'Clear What for' })),
}
