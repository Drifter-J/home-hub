import type { Meta, StoryObj } from '@storybook/react-vite'
import { Plus } from 'lucide-react'
import { Button } from './button'

const meta = { title: 'Button', component: Button, args: { children: 'Save' } } satisfies Meta<typeof Button>
export default meta
type Story = StoryObj<typeof meta>

export const Primary: Story = {}
/** The accent is the signed-in person's colour, and off-white before anyone signs in. */
export const PrimaryForMeldee: Story = { globals: { me: 'meldee' } }
export const PrimaryForNobody: Story = { globals: { me: 'nobody' } }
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

export const Focused: Story = { play: ({ canvas }) => canvas.getByRole('button').focus() }
