import type { Meta, StoryObj } from '@storybook/react-vite'
import { mocked } from 'storybook/test'
import { signIn, useEmail } from '@/shared/data/store'
import { focused } from '../../.storybook/focused'
import { tap } from '../../.storybook/page'
import SignIn from './SignIn'

/** Sign-in, and what an account sees the first time or in the wrong place. */
const meta = {
  title: 'Sign in',
  component: SignIn,
  parameters: { layout: 'fullscreen' },
  args: { auth: { status: 'signedOut' }, as: 'phone' },
  beforeEach: () => {
    mocked(useEmail).mockReturnValue('someone@example.com')
  },
} satisfies Meta<typeof SignIn>
export default meta
type Story = StoryObj<typeof meta>
type Play = NonNullable<Story['play']>

const fillIn: Play = async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByLabelText('Email'), 'someone@example.com')
  await userEvent.type(canvas.getByLabelText('Password'), 'not-a-real-one')
}

/** Nobody has signed in, so the accent is off-white. */
export const SignedOut: Story = { globals: { person: 'nobody' } }

export const Focused: Story = { ...SignedOut, play: ({ canvas }) => focused(canvas.getByLabelText('Email')) }

export const FilledIn: Story = { ...SignedOut, play: fillIn }

export const WrongPassword: Story = {
  ...SignedOut,
  beforeEach: () => {
    mocked(signIn).mockResolvedValue('That email or password isn’t right.')
  },
  play: async (context) => {
    await fillIn(context)
    await tap(context.userEvent, context.canvas.getByRole('button', { name: 'Sign in' }))
    await context.canvas.findByRole('alert')
  },
}

/** The password was right, but the connection dropped before the app could open. */
export const CutOff: Story = { ...SignedOut, args: { auth: { status: 'signedOut', cutOff: true } }, play: fillIn }

/** While the answer is on its way. */
export const SigningIn: Story = {
  ...SignedOut,
  beforeEach: () => {
    mocked(signIn).mockReturnValue(new Promise(() => {}))
  },
  play: async (context) => {
    await fillIn(context)
    await tap(context.userEvent, context.canvas.getByRole('button', { name: 'Sign in' }))
  },
}

/** Straight after deleting an account. */
export const AccountDeleted: Story = { ...SignedOut, args: { auth: { status: 'signedOut', deleted: true } } }

/** The first time: the account says, once, which person it is. */
export const ConfirmPerson: Story = {
  ...SignedOut,
  args: { auth: { status: 'needsRole', allowed: 'jay' } },
}

export const ConfirmTheWall: Story = {
  ...SignedOut,
  args: { auth: { status: 'needsRole', allowed: 'wall' }, as: 'wall' },
}

/** An account nobody has allowed a role. */
export const NotSetUpYet: Story = { ...SignedOut, args: { auth: { status: 'needsRole', allowed: null } } }

/** A person's account on the wall screen. */
export const PersonOnTheWall: Story = {
  ...SignedOut,
  args: { auth: { status: 'needsRole', allowed: 'mel' }, as: 'wall' },
}

/** The wall's account on a phone. */
export const TheWallOnAPhone: Story = {
  ...SignedOut,
  args: { auth: { status: 'needsRole', allowed: 'wall' } },
}
