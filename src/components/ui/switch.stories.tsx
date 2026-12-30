import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../../.storybook/focused'
import { Switch } from './switch'

const meta = { title: 'Switch', component: Switch, args: { 'aria-label': 'All day' } } satisfies Meta<typeof Switch>
export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {}
export const On: Story = { args: { defaultChecked: true } }
export const DisabledOff: Story = { args: { disabled: true } }
export const DisabledOn: Story = { args: { disabled: true, defaultChecked: true } }
export const Focused: Story = { play: ({ canvas }) => focused(canvas.getByRole('switch')) }
