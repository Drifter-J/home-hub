import type { Meta, StoryObj } from '@storybook/react-vite'
import { mocked } from 'storybook/test'
import { deleteAccount } from '@/shared/data/store'
import { given } from '../../../.storybook/home'
import { onPage, tap } from '../../../.storybook/page'
import { YourData } from './YourData'

/** The card in Settings for taking a copy of your data and deleting your account, and the sheet that asks first. */
const meta = {
  title: 'Your data',
  component: YourData,
  args: { me: 'jay', shared: true },
} satisfies Meta<typeof YourData>
export default meta
type Story = StoryObj<typeof meta>
type Play = NonNullable<Story['play']>

const ask: Play = async ({ canvas, canvasElement, userEvent }) => {
  await tap(userEvent, canvas.getByRole('button', { name: 'Delete my account' }))
  await onPage(canvasElement).findByRole('dialog')
}
const confirm: Play = async (context) => {
  await ask(context)
  const page = onPage(context.canvasElement)
  await context.userEvent.type(page.getByLabelText('Your password'), 'not-a-real-one')
  await tap(context.userEvent, page.getByRole('button', { name: 'Delete' }))
}

export const Ready: Story = {}

/** With no online account there is nothing to delete. */
export const OnThisDevice: Story = { args: { shared: false } }

/** Before the first fetch, a copy would be missing things, so it waits. */
export const NotFetchedYet: Story = { beforeEach: () => given({ moneyKnown: false }) }

/** What is shared stays for the other person. */
export const Deleting: Story = { play: ask }

/** Nobody else is left, so everything goes. */
export const DeletingTheLastAccount: Story = { beforeEach: () => given({ alone: true }), play: ask }

export const WrongPassword: Story = {
  beforeEach: () => {
    mocked(deleteAccount).mockResolvedValue('That email or password isn’t right.')
  },
  play: async (context) => {
    await confirm(context)
    await onPage(context.canvasElement).findByText('That email or password isn’t right.')
  },
}

/** While the server works. */
export const BeingDeleted: Story = {
  beforeEach: () => {
    mocked(deleteAccount).mockReturnValue(new Promise(() => {}))
  },
  play: confirm,
}
