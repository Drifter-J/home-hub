import type { Meta, StoryObj } from '@storybook/react-vite'
import { day, given, LOCKED_PLAN, PLANS, REPEATING_PLAN, SYNCING } from '../../../.storybook/home'
import { onPage, tap } from '../../../.storybook/page'
import { PlanSheet, type Draft } from './PlanSheet'

const NEW: Draft = { title: '', owner: 'jaye', date: day(0), start: 13 * 60, end: 14 * 60 }
const plan = (id: string): Draft => PLANS.find((saved) => saved.id === id) ?? NEW

const meta = {
  title: 'Plan sheet',
  component: PlanSheet,
  args: { draft: NEW, me: 'jaye', onClose: () => {} },
} satisfies Meta<typeof PlanSheet>
export default meta
type Story = StoryObj<typeof meta>

/** Nothing typed yet, so it can't be saved. */
export const New: Story = {}

export const Edit: Story = { args: { draft: plan('ramen') } }

export const AllDay: Story = { args: { draft: plan('bins') } }

/** The other person hasn't accepted the invitation yet. */
export const Tentative: Story = { args: { draft: plan('cinema') } }

/** One day of a plan that repeats in Google Calendar: whose it is can't be changed here. */
export const Repeating: Story = { args: { draft: REPEATING_PLAN } }

/** A plan only Google Calendar can change. */
export const Locked: Story = { args: { draft: LOCKED_PLAN } }

export const LockedAllDay: Story = {
  args: { draft: { id: 'away', owner: 'both', title: 'Away', date: day(2), tentative: true, google: 'locked' } },
}

/** While Google Calendar is syncing, making a plan for both says who gets the invitation. */
export const InvitingTheOther: Story = {
  args: { draft: plan('dentist') },
  beforeEach: () => given({ shared: true, google: SYNCING }),
  play: async ({ canvasElement, userEvent }) => {
    const sheet = onPage(canvasElement)
    await tap(userEvent, await sheet.findByRole('button', { name: 'Shared' }))
  },
}

/** An end before its start is said, and can't be saved. */
export const EndsBeforeItStarts: Story = {
  args: { draft: { ...NEW, title: 'Lunch', start: 14 * 60, end: 13 * 60 } },
}
