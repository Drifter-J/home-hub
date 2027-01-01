import type { Meta, StoryObj } from '@storybook/react-vite'
import { given } from '../../.storybook/home'
import WallTest from './WallTest'

/** What the Samsung loads: the wall, fitted to the screen, on at its times and dark the rest of the day. */
const meta = {
  title: 'Wall screen',
  component: WallTest,
  tags: ['wall'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
} satisfies Meta<typeof WallTest>
export default meta
type Story = StoryObj<typeof meta>

/** Outside its times the wall is off: black, until someone touches it. */
export const Off: Story = {
  beforeEach: () => given({ hub: { settings: { wallTimes: [], wakeMinutes: 10 } } }),
}
