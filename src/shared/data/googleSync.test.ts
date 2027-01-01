// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { trackListeners } from '../../../tests/units/listeners'
import type { Plan } from './types'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server, offline } = pretend

/** What the phones ask of the server function that syncs with Google Calendar, against a pretend one. */
const WORKING = { connected: true, ready: true, synced_at: '2027-01-14T10:00:00Z', problem: null }
const plan: Plan = { id: 'a', owner: 'jay', title: 'Dentist', date: '2027-01-14' }
const settle = () => act(() => vi.advanceTimersByTimeAsync(1))
const actions = () => server.askedGoogle.map((asked) => ('action' in asked ? asked.action : null))

async function open(role = 'jaye', status: object | null = WORKING) {
  const store = await import('./store')
  server.rows.members = { role }
  server.rows.google_status = status
  server.session({ user: { id: 'u1' } })
  await settle()
  return { store, status: () => renderHook(() => store.useGoogle()).result.current }
}

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  forget = trackListeners()
  vi.useFakeTimers()
  localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
})
afterEach(() => {
  forget()
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('knowing whether Google works', () => {
  it('is fetched for people, and never asked for by the wall', async () => {
    expect((await open()).status()).toMatchObject({ connected: true, ready: true })
    vi.resetModules()
    pretend.reset()
    expect((await open('wall')).status()).toBeNull()
    expect(server.asked.some((asked) => asked.table === 'google_status')).toBe(false)
  })

  it('stays unknown if it can’t be read', async () => {
    server.answer = ({ table }) => (table === 'google_status' ? offline : undefined)
    expect((await open()).status()).toBeNull()
  })
})

describe('syncing after a change', () => {
  const change = async (status: object, next: 'plan' | 'todo') => {
    const { store } = await open('jaye', status)
    const todo = { id: 'b', list: 'jay', title: 'Bins', createdAt: 1 } as const
    act(
      () =>
        void store.updateHub((old) =>
          next === 'plan' ? { ...old, plans: [plan] } : { ...old, todos: [...old.todos, todo] },
        ),
    )
    await settle()
    return actions()
  }
  it('asks for a sync once a plan is saved', async () => expect(await change(WORKING, 'plan')).toEqual(['sync']))
  it('does not for anything else', async () => expect(await change(WORKING, 'todo')).toEqual([]))
  it('does not until the calendars are chosen', async () =>
    expect(await change({ ...WORKING, ready: false }, 'plan')).toEqual([]))
})

describe('syncing a plan that was waiting when the app was closed', () => {
  beforeEach(() => {
    const row = { id: 'a', owner: 'jaye', title: 'Dentist', on_date: '2027-01-14' }
    localStorage.setItem('hub-pending-v1', JSON.stringify([{ table: 'plans', kind: 'save', id: 'a', row }]))
    localStorage.setItem('hub-role', 'jaye')
  })

  it('asks for a sync when the app opens', async () => {
    await open()
    expect(actions()).toEqual(['sync'])
  })

  it('asks for a sync once the connection is back', async () => {
    server.answer = () => offline
    await open()
    expect(actions()).toEqual([])
    server.answer = () => undefined
    dispatchEvent(new Event('online'))
    await settle()
    expect(actions()).toEqual(['sync'])
  })
})

describe('asking for things', () => {
  it('only ever sends someone to Google’s own page', async () => {
    const { store } = await open()
    server.google = () => ({ url: 'https://accounts.google.com/agree' })
    expect(await store.googleConnectUrl()).toBe('https://accounts.google.com/agree')
    server.google = () => ({ url: 'https://example.test/pretending' })
    expect(await store.googleConnectUrl()).toBeNull()
    server.google = () => null
    expect(await store.googleConnectUrl()).toBeNull()
  })

  it('lists, chooses and disconnects, and says when that failed', async () => {
    const { store } = await open()
    server.google = () => ({ calendars: [{ id: 'm', name: 'Mel', writable: true }], chosen: {} })
    expect((await store.googleCalendars())?.calendars).toHaveLength(1)
    const picked = { mel: 'm', jay: 'j' }
    expect(await store.chooseCalendars(picked)).toBe(true)
    expect(server.askedGoogle.at(-1)).toEqual({ action: 'choose', meldee: 'm', jaye: 'j' })
    expect(await store.disconnectGoogle()).toBe(true)
    server.google = () => null
    expect(await store.googleCalendars()).toBeNull()
    expect(await store.chooseCalendars(picked)).toBe(false)
    expect(await store.disconnectGoogle()).toBe(false)
  })

  it('has nobody to ask without an online account', async () => {
    vi.stubEnv('VITE_LOCAL_ONLY', '1')
    const store = await import('./store')
    expect(await store.googleConnectUrl()).toBeNull()
  })
})
