import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '@/components/ui/button'
import { APP_NAME, FrontPage } from './FrontPage'

/** The page shown before, or instead of, the app: the mark, a title, a line or two, then what can be done. */
const meta = {
  title: 'Front page',
  component: FrontPage,
  parameters: { layout: 'fullscreen' },
  args: {
    title: 'Not set up yet',
    intro: <p>This account hasn’t been given a role yet.</p>,
    children: <Button>Sign out</Button>,
  },
} satisfies Meta<typeof FrontPage>
export default meta
type Story = StoryObj<typeof meta>

export const Titled: Story = {}

/** The title is the app's name, at the one size nothing else uses. */
export const Wordmark: Story = {
  args: {
    wordmark: true,
    title: APP_NAME,
    intro: <p>Plans, to-dos and money for the two of you.</p>,
    children: <Button>Sign in</Button>,
  },
}

/** Two lines of introduction and two things to do: the second is never another primary. */
export const TwoActions: Story = {
  args: {
    title: 'Who are you?',
    intro: (
      <>
        <p>Signed in as this account.</p>
        <p>It can’t be changed in the app.</p>
      </>
    ),
    children: (
      <>
        <Button>Yes, that’s me</Button>
        <Button variant="secondary">Not you? Sign out</Button>
      </>
    ),
  },
}
