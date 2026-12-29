import { describe, expect, it } from 'vitest'
import { canUse, googleNotice, parseCalendars, parseGoogleStatus } from './google'

const NOW = Date.UTC(2027, 0, 14, 10)
const working = { connected: true, ready: true, syncedAt: NOW }

describe('the notice about Google Calendar', () => {
  it('says nothing when it works, is not connected, or had one bad try', () => {
    expect(googleNotice(working, NOW)).toBeNull()
    expect(googleNotice(null, NOW)).toBeNull()
    expect(googleNotice({ connected: false, ready: false }, NOW)).toBeNull()
    expect(googleNotice({ ...working, problem: 'failed' }, NOW + 60_000)).toBeNull()
  })
  it('asks for what is needed', () => {
    expect(googleNotice({ ...working, problem: 'signed_out' }, NOW)).toMatch(/Reconnect/)
    expect(googleNotice({ ...working, problem: 'calendar_missing' }, NOW)).toMatch(/shared/)
    expect(googleNotice({ connected: true, ready: false }, NOW)).toMatch(/Choose/)
  })
  it('owns up when nothing has arrived for over an hour', () =>
    expect(googleNotice(working, NOW + 61 * 60_000)).toMatch(/hour/))
  it('owns up when the first update never arrived', () => {
    expect(googleNotice({ connected: true, ready: true, problem: 'failed' }, NOW)).toMatch(/hasn’t updated yet/)
    expect(googleNotice({ connected: true, ready: true }, NOW)).toBeNull()
  })
})

describe('choosing calendars', () => {
  const list = parseCalendars({
    calendars: [
      { id: 'a', name: 'Meldee', writable: true },
      { id: 'b', name: 'Jaye', writable: true },
      { id: 'c', name: 'Work', writable: false },
      { damaged: true },
    ],
    chosen: { meldee: 'a', stranger: 'b' },
  })
  if (!list) throw new Error('The list was refused')
  it('drops anything damaged or unknown', () => {
    expect(list.calendars).toHaveLength(3)
    expect(list.chosen).toEqual({ meldee: 'a' })
  })
  it('needs two different calendars that can be changed', () => {
    expect(canUse(list, { meldee: 'a', jaye: 'b' })).toBe(true)
    expect(canUse(list, { meldee: 'a', jaye: 'a' })).toBe(false)
    expect(canUse(list, { meldee: 'a', jaye: 'c' })).toBe(false)
    expect(canUse(list, { meldee: 'a' })).toBe(false)
    expect(canUse(list, {})).toBe(false)
  })
})

it('refuses a damaged status', () => {
  expect(parseGoogleStatus({ connected: 'yes' })).toBeNull()
  expect(parseGoogleStatus({ connected: true, ready: false, synced_at: null, problem: null })).toEqual({
    connected: true,
    ready: false,
  })
})

it('takes in only problems it knows, and a list with nothing chosen yet', () => {
  const status = { connected: true, ready: true, synced_at: null }
  expect(parseGoogleStatus({ ...status, problem: 'failed' })).toMatchObject({ problem: 'failed' })
  expect(parseGoogleStatus({ ...status, problem: 'something new' })).not.toHaveProperty('problem')
  expect(parseCalendars({ calendars: [] })).toEqual({ calendars: [], chosen: {} })
  expect(parseCalendars({ calendars: 'none' })).toBeNull()
})
