// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { trackListeners } from '../../tests/units/listeners'

/** What happens to a to-do that is in the calendar when its event is changed in Google, which no flow can do. */
const pretend = await vi.hoisted(() => import('../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server } = pretend

const ID = 'a'.repeat(24)
const TODO = {
  id: ID,
  list: 'jaye',
  title: 'Collect the parcel',
  due: '2027-01-14',
  created_at: '2027-01-01T00:00:00Z',
}
const EVENT = {
  id: ID,
  owner: 'jaye',
  title: TODO.title,
  date: TODO.due,
  start_min: null,
  end_min: null,
  google: 'open',
}

let forget = () => {}
const settle = () => act(() => new Promise((drawn) => setTimeout(drawn, 20)))
/** The Google sync changes the plan, and the database tells the phone. */
const fromGoogle = (changes: object) =>
  act(() => server.live('plans', { eventType: 'UPDATE', new: { ...EVENT, ...changes } }))
const row = () => within(screen.getByRole('main')).getByRole('listitem').textContent

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ now: new Date('2027-01-14T10:20:00'), toFake: ['Date'] })
  pretend.reset()
  forget = trackListeners()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  history.replaceState(null, '', '/#/todos')
  server.rows.members = { role: 'jaye' }
  server.rows.todos = [TODO]
  server.rows.plans = [EVENT]
  const { default: PhoneApp } = await import('./PhoneApp')
  server.session({ user: { id: 'u1' } })
  await settle()
  render(<PhoneApp />)
  await settle()
})
afterEach(() => {
  cleanup()
  forget()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('takes the event’s new title, day and time, and keeps them once it is saved', async () => {
  expect(row()).toBe('Collect the parcelToday')
  fromGoogle({ title: 'Collect both parcels', date: '2027-01-15', start_min: 840, end_min: 870 })
  expect(row()).toBe('Collect both parcelsTomorrow, 14:00')
  /* Nothing is sent just for showing it. */
  expect(server.rows.todos).toEqual([TODO])

  fireEvent.click(screen.getByRole('button', { name: 'Tick off Collect both parcels' }))
  await settle()
  expect(server.rows.todos).toMatchObject([{ title: 'Collect both parcels', due: '2027-01-15' }])
  /* Ticking it off is no change to the event. */
  expect(server.asked.filter(({ table, verb }) => table === 'plans' && verb !== 'select')).toEqual([])

  act(() => server.live('plans', { eventType: 'DELETE', old: { id: ID } }))
  fireEvent.click(screen.getByRole('button', { name: 'Untick Collect both parcels' }))
  expect(row()).toBe('Collect both parcelsTomorrow')
})

it('keeps its own title when the event is made private', () => {
  fromGoogle({ title: 'Busy', date: '2027-01-15', google: 'locked' })
  expect(row()).toBe('Collect the parcelTomorrow')
})
