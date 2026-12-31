import type { Meta, StoryObj } from '@storybook/react-vite'
import { ErrorFallback } from './ErrorFallback'

/** The whole page, when the app itself broke. As in the app, it loads the page again after 30 seconds. */
const meta = { title: 'Error page', component: ErrorFallback, parameters: { layout: 'fullscreen' } } satisfies Meta<
  typeof ErrorFallback
>
export default meta
type Story = StoryObj<typeof meta>

export const SomethingWentWrong: Story = {}

/** Before anyone has signed in, when the accent is off-white. */
export const SignedOut: Story = { globals: { person: 'nobody' } }
