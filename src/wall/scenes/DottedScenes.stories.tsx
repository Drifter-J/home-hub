import type { Meta, StoryObj } from '@storybook/react-vite'
import { DottedScenes } from './DottedScenes'

/**
 * The strip at the top of the wall's calendar through 2027. Here it plays its scenes one after another, as on the
 * wall. With Reduce Motion, which the picture test sets, the three stand in a row and keep still.
 */
const meta = {
  title: 'Dotted scenes',
  component: DottedScenes,
  tags: ['wall-part'],
  globals: { viewport: { value: 'wall' } },
  args: { raining: false, night: false },
} satisfies Meta<typeof DottedScenes>
export default meta
type Story = StoryObj<typeof meta>

/** Change `raining` and `night` to see the scene that fits each come round every other time. */
export const Scenes: Story = {}
