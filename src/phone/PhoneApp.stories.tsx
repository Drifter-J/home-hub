import type { Meta, StoryObj } from '@storybook/react-vite'
import { mocked } from 'storybook/test'
import { useAuth } from '@/shared/data/store'
import { useTrains } from '@/shared/live/hooks'
import { FULL, given } from '../../.storybook/home'
import PhoneApp from './PhoneApp'

/**
 * The pages the phone shows in place of a screen. Each screen has stories of its own, drawn in the app with its
 * tab bar: Home, Calendar, To-dos, Money and Settings.
 */
const meta = { title: 'Phone app', component: PhoneApp, parameters: { layout: 'fullscreen' } } satisfies Meta<
  typeof PhoneApp
>
export default meta
type Story = StoryObj<typeof meta>

/** The first time, with no online account. Each button is its person's colour, and nothing is the accent yet. */
export const WhoIsUsingThisPhone: Story = { globals: { person: 'nobody' } }

const THE_WALL = { status: 'ready', role: 'wall' } as const

/** Signed in on a phone with the account made for the wall. */
export const TheWallsAccount: Story = {
  globals: { person: 'nobody' },
  beforeEach: () => {
    mocked(useAuth).mockReturnValue(THE_WALL)
  },
}

/** A screen that broke leaves the tab bar working, and says it will try again. */
export const ScreenHitAProblem: Story = {
  beforeEach: () => {
    given({ hub: FULL })
    mocked(useTrains).mockImplementation(() => {
      throw new Error('A story broke this screen on purpose')
    })
  },
}
