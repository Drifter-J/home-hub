import { PEOPLE, personFrom, type Person } from '@/shared/people'
import { isFields } from './parse'

/** What the phones know about the Google Calendar connection. Checked on the way in, like all outside data. */
export interface GoogleStatus {
  connected: boolean
  /** Both calendars are picked, so plans are syncing. */
  ready: boolean
  syncedAt?: number
  problem?: 'signed_out' | 'calendar_missing' | 'failed'
}

export function parseGoogleStatus(row: unknown): GoogleStatus | null {
  if (!isFields(row) || typeof row.connected !== 'boolean' || typeof row.ready !== 'boolean') return null
  const at = typeof row.synced_at === 'string' ? Date.parse(row.synced_at) : NaN
  const { problem } = row
  return {
    connected: row.connected,
    ready: row.ready,
    ...(!Number.isNaN(at) && { syncedAt: at }),
    ...((problem === 'signed_out' || problem === 'calendar_missing' || problem === 'failed') && { problem }),
  }
}

export interface CalendarChoice {
  id: string
  name: string
  writable: boolean
}
export interface CalendarList {
  calendars: CalendarChoice[]
  chosen: Partial<Record<Person, string>>
}

export function parseCalendars(value: unknown): CalendarList | null {
  if (!isFields(value) || !Array.isArray(value.calendars)) return null
  const chosen = isFields(value.chosen) ? value.chosen : {}
  return {
    calendars: value.calendars.flatMap((item: unknown) =>
      isFields(item) && typeof item.id === 'string' && typeof item.name === 'string'
        ? [{ id: item.id, name: item.name, writable: item.writable === true }]
        : [],
    ),
    chosen: Object.fromEntries(
      Object.entries(chosen).flatMap(([name, id]) => {
        const person = personFrom(name)
        return person && typeof id === 'string' ? [[person, id]] : []
      }),
    ),
  }
}

/** A calendar each, not the same one twice, and both open to changes. */
export const canUse = (list: CalendarList, picked: Partial<Record<Person, string>>): boolean =>
  picked.mel !== picked.jay &&
  PEOPLE.every((person) => list.calendars.some((c) => c.id === picked[person] && c.writable))

const QUIET_FOR_MS = 60 * 60_000

/** What to tell someone about the sync, or null when all is well. A short hiccup isn't worth a notice. */
export function googleNotice(status: GoogleStatus | null, now: number): string | null {
  if (!status?.connected) return null
  if (status.problem === 'signed_out') return 'Google signed the hub out. Reconnect Google Calendar.'
  if (!status.ready) return 'Choose whose calendar is whose.'
  if (status.problem === 'calendar_missing')
    return 'The hub can’t open one of your calendars. Check it is still shared.'
  /* It has never worked, so there is no last time to wait an hour from. */
  if (status.problem === 'failed' && status.syncedAt === undefined)
    return 'Google Calendar hasn’t updated yet. The hub keeps trying.'
  return status.syncedAt !== undefined && now - status.syncedAt > QUIET_FOR_MS
    ? 'Google Calendar hasn’t updated for over an hour.'
    : null
}
