import type { Meta, StoryObj } from '@storybook/react-vite'
import { given } from '../../../.storybook/home'
import { YourData } from './YourData'

/** The card in Settings for taking a copy of your data. */
const meta = {
  title: 'Your data',
  component: YourData,
  args: { me: 'jaye' },
} satisfies Meta<typeof YourData>
export default meta
type Story = StoryObj<typeof meta>

export const Ready: Story = {}

/** Before the first fetch, a copy would be missing things, so it waits. */
export const NotFetchedYet: Story = { beforeEach: () => given({ moneyKnown: false }) }
