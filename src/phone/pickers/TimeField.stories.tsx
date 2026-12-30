import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../../.storybook/focused'
import { useState } from 'react'
import { wellClass } from '../styles'
import { TimeField, TimeRangeField } from './TimeField'

function OneTime() {
  const [time, setTime] = useState(15 * 60)
  return <TimeField label="From" value={time} onChange={setTime} />
}

function StartAndEnd() {
  const [range, setRange] = useState({ start: 19 * 60, end: 20 * 60 + 30 })
  return (
    <div className={wellClass}>
      <TimeRangeField label="Time" value={range} onChange={setRange} />
    </div>
  )
}

export default { title: 'Time picker' } satisfies Meta

const open: StoryObj['play'] = ({ canvas, userEvent }) => userEvent.click(canvas.getByRole('button'))

export const Single: StoryObj = { render: () => <OneTime /> }
export const SingleFocused: StoryObj = { ...Single, play: ({ canvas }) => focused(canvas.getByRole('button')) }
export const SingleOpen: StoryObj = { ...Single, play: open }
export const Range: StoryObj = { render: () => <StartAndEnd /> }
export const RangeOpen: StoryObj = { ...Range, play: open }
