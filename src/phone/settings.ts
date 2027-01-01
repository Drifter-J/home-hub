import { googleNotice, type GoogleStatus } from '@/shared/data/google'
import type { SyncState } from '@/shared/data/store'
import { format } from '@/shared/dates'
import { otherPerson, ownerName, type Person } from '@/shared/people'

/** The words Settings puts on screen. */

export const WAKE_CHOICES = [5, 10, 30]

/** A time added to the wall's list starts as an hour at midday, ready to be changed. */
export const NEW_WALL_TIME = { from: 12 * 60, to: 13 * 60 }

export interface Saving {
  /** Which picture goes beside the words, so the state is never told by colour alone. */
  kind: 'device' | 'saved' | 'waiting' | 'undone'
  headline: string
  detail: string
}

/** What the Saving card says. `shared` is false when this phone keeps everything to itself. */
export function savingWords(shared: boolean, sync: Pick<SyncState, 'waiting' | 'problem'>, me: Person): Saving {
  if (!shared) return { kind: 'device', headline: 'Everything is saved', detail: 'On this device only.' }
  if (sync.problem) return { kind: 'undone', headline: 'Something wasn’t saved', detail: sync.problem }
  if (sync.waiting === 0)
    return {
      kind: 'saved',
      headline: 'Everything is saved',
      detail: `Shared with ${ownerName[otherPerson(me)]}’s phone and the wall.`,
    }
  return {
    kind: 'waiting',
    headline: `${sync.waiting} ${sync.waiting === 1 ? 'change is' : 'changes are'} waiting to send`,
    detail: 'They go when the connection is back.',
  }
}

/** Signing out drops what hasn't been sent, so the button says how much that is. */
export const signOutWords = (waiting: number) =>
  waiting === 0 ? 'Sign out' : `Sign out and lose ${waiting} unsent ${waiting === 1 ? 'change' : 'changes'}`

/** What deleting the account says first. `alone` is when nobody else is left to keep what is shared. */
export const deleteWords = (me: Person, alone: boolean) =>
  alone
    ? 'Nobody else is left, so everything is deleted for good: money, plans, to-dos, settings and the wall’s account. Events in Google Calendar stay there.'
    : `Your sign-in, to-dos and plans are deleted for good. ${ownerName[otherPerson(me)]} keeps shared money, plans for both and the Groceries list. Google Calendar is disconnected, and its events stay there.`

export interface GoogleWords {
  /** One or two words for the badge beside the heading. */
  badge: string
  /** `solid` stands out without a colour, for something that needs doing. */
  tone: 'grey' | 'quiet' | 'solid'
  detail: string
}

/** What the Google Calendar card says. `status` is null until the hub has answered. */
export function googleWords(status: GoogleStatus | null, now: number): GoogleWords {
  if (!status) return { badge: 'Checking', tone: 'quiet', detail: 'Checking…' }
  if (!status.connected)
    return {
      badge: 'Not connected',
      tone: 'quiet',
      detail:
        'Not connected, so plans added here stay in the hub. Sign in with the account both calendars are shared with.',
    }
  const notice = googleNotice(status, now)
  if (notice) return { badge: 'Needs a look', tone: 'solid', detail: notice }
  return {
    badge: 'Connected',
    tone: 'grey',
    detail:
      status.syncedAt === undefined
        ? 'Connected. The first update is on its way.'
        : `Up to date at ${format(new Date(status.syncedAt), { hour: '2-digit', minute: '2-digit' })}.`,
  }
}
