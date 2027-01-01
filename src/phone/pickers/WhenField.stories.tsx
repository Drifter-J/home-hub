import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { tap } from '../../../.storybook/page'
import { whenOf, type When } from './times'
import { WhenField } from './WhenField'

function Choice({ first }: { first: When }) {
  const [when, setWhen] = useState(first)
  return (
    <div className="grid gap-4">
      <WhenField value={when} onChange={setWhen} />
    </div>
  )
}

export default { title: 'When picker' } satisfies Meta

export const AllDay: StoryObj = { render: () => <Choice first={whenOf()} /> }

/** All day switched off: the time opens under it. */
export const Timed: StoryObj = {
  ...AllDay,
  play: ({ canvas, userEvent }) => tap(userEvent, canvas.getByRole('switch', { name: 'All day' })),
}

export const EndsBeforeItStarts: StoryObj = {
  render: () => <Choice first={whenOf({ start: 14 * 60, end: 13 * 60 })} />,
}
