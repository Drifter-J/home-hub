import type { Meta, StoryObj } from '@storybook/react-vite'
import { mocked } from 'storybook/test'
import { googleCalendars } from '@/shared/data/store'
import { given, NOW, SYNCING } from '../../../.storybook/home'
import { onPage } from '../../../.storybook/page'
import { GoogleCalendar } from './GoogleCalendar'

/** The Google Calendar card in Settings, in each state of the connection, and its two sheets. */
const meta = { title: 'Google Calendar', component: GoogleCalendar } satisfies Meta<typeof GoogleCalendar>
export default meta
type Story = StoryObj<typeof meta>
type Play = NonNullable<Story['play']>

const CALENDARS = [
  { id: 'one', name: 'Personal', writable: true },
  { id: 'two', name: 'Home and family', writable: true },
  { id: 'three', name: 'Bank holidays', writable: false },
]

const choose: Play = async ({ canvas, canvasElement, userEvent }) => {
  await userEvent.click(canvas.getByRole('button', { name: 'Choose calendars' }))
  await onPage(canvasElement).findByRole('dialog')
}

/** Until the hub has answered. */
export const Checking: Story = {}

export const NotConnected: Story = { beforeEach: () => given({ google: { connected: false, ready: false } }) }

/** Signed in to Google, with the calendars still to choose: that is now the main action. */
export const CalendarsToChoose: Story = { beforeEach: () => given({ google: { connected: true, ready: false } }) }

/** Just set up, before the first update. */
export const FirstUpdateOnItsWay: Story = { beforeEach: () => given({ google: { connected: true, ready: true } }) }

export const UpToDate: Story = { beforeEach: () => given({ google: SYNCING }) }

/** Google signed the hub out, so it has to be connected again. */
export const SignedOut: Story = {
  beforeEach: () => given({ google: { ...SYNCING, problem: 'signed_out' } }),
}

export const CalendarMissing: Story = {
  beforeEach: () => given({ google: { ...SYNCING, problem: 'calendar_missing' } }),
}

/** It has never worked. */
export const NotUpdatedYet: Story = {
  beforeEach: () => given({ google: { connected: true, ready: true, problem: 'failed' } }),
}

export const QuietForOverAnHour: Story = {
  beforeEach: () => given({ google: { connected: true, ready: true, syncedAt: NOW.getTime() - 2 * 3_600_000 } }),
}

/** Whose calendar is whose, with a view-only one that can't be picked. */
export const ChoosingCalendars: Story = {
  beforeEach: () => {
    given({ google: SYNCING })
    mocked(googleCalendars).mockResolvedValue({ calendars: CALENDARS, chosen: { meldee: 'one', jaye: 'two' } })
  },
  play: async (context) => {
    await choose(context)
    await onPage(context.canvasElement).findByRole('button', { name: 'Save' })
  },
}

/** The hub's Google account can only see one calendar so far, so it says how to share the other. */
export const OneCalendarShared: Story = {
  beforeEach: () => {
    given({ google: { connected: true, ready: false } })
    mocked(googleCalendars).mockResolvedValue({ calendars: CALENDARS.slice(0, 1), chosen: {} })
  },
  play: ChoosingCalendars.play,
}

export const AskingGoogle: Story = {
  beforeEach: () => {
    given({ google: SYNCING })
    mocked(googleCalendars).mockReturnValue(new Promise(() => {}))
  },
  play: choose,
}

export const CouldNotReachGoogle: Story = {
  beforeEach: () => {
    given({ google: SYNCING })
    mocked(googleCalendars).mockResolvedValue(null)
  },
  play: async (context) => {
    await choose(context)
    await onPage(context.canvasElement).findByText(/Couldn’t reach Google/)
  },
}

/** Disconnecting says what leaves the hub first. */
export const Disconnecting: Story = {
  beforeEach: () => given({ google: SYNCING }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Disconnect' }))
    await onPage(canvasElement).findByRole('dialog')
  },
}
