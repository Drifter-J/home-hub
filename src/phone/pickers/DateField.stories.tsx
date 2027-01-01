import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../../.storybook/focused'
import { useState } from 'react'
import type { IsoDate } from '@/shared/dates'
import { DateField } from './DateField'

function Example({ first, optional = false }: { first?: IsoDate; optional?: boolean }) {
  const [date, setDate] = useState(first)
  return (
    <DateField
      label={optional ? 'Due' : 'Date'}
      value={date}
      onChange={setDate}
      onClear={optional ? () => setDate(undefined) : undefined}
    />
  )
}

const meta = { title: 'Date picker', component: Example } satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

const open: Story['play'] = ({ canvas, userEvent }) =>
  userEvent.click(canvas.getByRole('button', { name: /^(Date|Due), / }))

export const Filled: Story = { args: { first: '2026-12-31' } }
export const NoDate: Story = { args: { optional: true } }
/** Where a date is optional, a cross takes it off. */
export const FilledOptional: Story = { args: { first: '2026-12-31', optional: true } }
export const Focused: Story = { ...Filled, play: ({ canvas }) => focused(canvas.getByRole('button')) }
export const Open: Story = { ...Filled, play: open }
/** Where a date is optional, the sheet offers "No date" too. */
export const OpenOptional: Story = { args: { first: '2026-12-31', optional: true }, play: open }
