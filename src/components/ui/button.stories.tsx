import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../../.storybook/focused'
import { Plus } from 'lucide-react'
import type { CSSProperties } from 'react'
import { ownerColour, PEOPLE } from '@/shared/people'
import { Button } from './button'

const meta = { title: 'Button', component: Button, args: { children: 'Save' } } satisfies Meta<typeof Button>
export default meta
type Story = StoryObj<typeof meta>

export const Primary: Story = {}
/** The main button takes the colour of whoever is signed in, and is off-white before anyone is. */
export const Accent: Story = {
  render: () => (
    <div className="grid gap-3">
      {[...PEOPLE.map((person) => ownerColour[person]), 'var(--ink)'].map((accent, index) => (
        <div key={accent} className="grid" style={{ '--accent': accent } as CSSProperties}>
          <Button>{index < PEOPLE.length ? `Person ${index + 1}` : 'Nobody signed in'}</Button>
        </div>
      ))}
    </div>
  ),
}
export const Secondary: Story = { args: { variant: 'secondary', children: 'Delete' } }
export const Tertiary: Story = { args: { variant: 'tertiary', children: 'Add a time' } }
export const Quiet: Story = { args: { variant: 'quiet', children: 'Add a plan' } }
export const WithIcon: Story = {
  args: {
    variant: 'tertiary',
    children: (
      <>
        <Plus aria-hidden="true" />
        Add a time
      </>
    ),
  },
}

export const Icons: Story = {
  render: () => (
    <div className="flex gap-3">
      <Button size="icon" aria-label="Add a plan">
        <Plus aria-hidden="true" />
      </Button>
      <Button size="icon" variant="tertiary" aria-label="Add a time">
        <Plus aria-hidden="true" />
      </Button>
    </div>
  ),
}

export const Disabled: Story = {
  args: { disabled: true },
  render: (args) => (
    <div className="flex flex-wrap gap-3">
      <Button {...args} variant="primary" />
      <Button {...args} variant="secondary" />
      <Button {...args} variant="tertiary" />
      <Button {...args} variant="quiet" />
    </div>
  ),
}

export const Focused: Story = { play: ({ canvas }) => focused(canvas.getByRole('button')) }
