import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../.storybook/focused'
import { useState } from 'react'
import { within } from 'storybook/test'
import { BottomSheet, Dropdown } from './parts'

const CALENDARS = [
  { value: 'a', label: 'Personal' },
  { value: 'b', label: 'Work' },
  { value: 'c', label: 'Bank holidays (view only)', disabled: true },
]

function Example({ first = null, disabled }: { first?: string | null; disabled?: boolean }) {
  const [value, setValue] = useState(first)
  return <Dropdown label="Calendar" choices={CALENDARS} value={value} onChange={setValue} disabled={disabled} />
}

const meta = { title: 'Dropdown', component: Example } satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
export const Filled: Story = { args: { first: 'a' } }
export const Focused: Story = { ...Filled, play: ({ canvas }) => focused(canvas.getByRole('combobox')) }
export const Disabled: Story = { args: { first: 'a', disabled: true } }
export const Open: Story = {
  ...Filled,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox'))
    await canvas.findByRole('listbox')
  },
}
/** Where the app uses it: the list has to open over the sheet, and stay on the screen. */
export const OpenInSheet: Story = {
  render: () => (
    <BottomSheet open onClose={() => {}} title="Choose calendars">
      <Example first="a" />
    </BottomSheet>
  ),
  play: async ({ canvasElement, userEvent }) => {
    /* Sheets are drawn outside the story's own element. */
    const field = await within(canvasElement.ownerDocument.body).findByRole('combobox')
    await userEvent.click(field)
    await within(canvasElement.ownerDocument.body).findByRole('listbox')
  },
}
