// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { trackListeners } from '../../tests/units/listeners'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server } = pretend

/** What can go wrong with Google Calendar in Settings. Connecting when all is well is a flow. */
const OFF = { connected: false, ready: false, synced_at: null, problem: null }
const CONNECTED = { ...OFF, connected: true }
const WORKING = { ...CONNECTED, ready: true, synced_at: new Date().toISOString() }
const LIST = {
  calendars: [
    { id: 'm', name: 'Meldee', writable: true },
    { id: 'j', name: 'Jaye', writable: true },
  ],
  chosen: { meldee: 'm', jaye: 'j' },
}

const settle = () => act(() => new Promise((drawn) => setTimeout(drawn, 20)))
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}
const says = (words: string | RegExp) => screen.queryByText(words) !== null

async function open(status: object, path = 'more') {
  history.replaceState(null, '', `/#/${path}`)
  server.rows.members = { role: 'jaye' }
  server.rows.google_status = status
  const { default: PhoneApp } = await import('./PhoneApp')
  server.session({ user: { id: 'u1' } })
  await settle()
  render(<PhoneApp />)
  await settle()
}

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  forget = trackListeners()
  localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
})
afterEach(() => {
  forget()
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('connecting', () => {
  it('goes to the page Google gives', async () => {
    await open(OFF)
    /* The browser here can't leave the page, and says so instead. */
    const left = vi.spyOn(console, 'error').mockImplementation(() => {})
    server.google = () => ({ url: 'https://accounts.google.com/agree' })
    await press('Connect Google Calendar')
    expect(server.askedGoogle).toEqual([{ action: 'connect' }])
    expect(screen.queryByText(/Couldn’t reach Google/)).toBeNull()
    left.mockRestore()
  })
  it('says so when Google can’t be reached, and can be tried again', async () => {
    await open({ ...WORKING, problem: 'signed_out' })
    server.google = () => null
    /* A badge says it needs doing, in words and not by colour. */
    expect(says('Needs a look')).toBe(true)
    await press('Reconnect')
    expect(says('Couldn’t reach Google. Try again.')).toBe(true)
    expect(screen.getByRole('button', { name: 'Reconnect' })).toHaveProperty('disabled', false)
  })
  it('says the first update is on its way', async () => {
    await open({ ...WORKING, synced_at: null })
    expect(says(/first update is on its way/)).toBe(true)
  })
  it('points to Settings from the calendar', async () => {
    await open(OFF, 'calendar')
    expect(screen.getByRole('link', { name: 'Connect it in More' }).getAttribute('href')).toBe('#/more')
  })
})

describe('choosing calendars', () => {
  it('says when the list can’t be fetched', async () => {
    await open(CONNECTED)
    server.google = () => null
    await press('Choose calendars')
    expect(says(/Close this and try again/)).toBe(true)
  })
  it('explains what to share when a calendar is missing or view-only', async () => {
    await open(CONNECTED)
    server.google = () => ({ calendars: [{ id: 'm', name: 'Meldee', writable: false }], chosen: {} })
    await press('Choose calendars')
    expect(says(/needs both calendars/)).toBe(true)
    expect(says(/Make changes to events/)).toBe(true)
    fireEvent.click(screen.getByRole('combobox', { name: 'Meldee’s calendar' }))
    await settle()
    const viewOnly = screen.getByRole('option', { name: 'Meldee (view only)' })
    expect(viewOnly.getAttribute('aria-disabled')).toBe('true')
  })
  it('stays open if the choice can’t be saved', async () => {
    await open(CONNECTED)
    server.google = (action) => (action === 'calendars' ? LIST : null)
    await press('Choose calendars')
    await press('Save')
    expect(says('Couldn’t save that. Try again.')).toBe(true)
    expect(screen.getByRole('heading', { name: 'Whose calendar is whose' })).toBeDefined()
  })
  it('ignores a list that arrives after it was closed', async () => {
    await open(CONNECTED)
    server.google = () => LIST
    fireEvent.click(screen.getByRole('button', { name: 'Choose calendars' }))
    cleanup()
    await settle()
    expect(server.askedGoogle).toEqual([{ action: 'calendars' }])
  })
})

describe('disconnecting', () => {
  it('asks first, and says whether it worked', async () => {
    await open(WORKING)
    const sheetButton = async (name: string) => {
      const found = screen.getAllByRole('button', { name }).at(-1)
      if (!found) throw new Error(`No ${name} button`)
      fireEvent.click(found)
      await settle()
    }
    await press('Disconnect')
    await sheetButton('Keep it')
    expect(server.askedGoogle).toEqual([])

    await press('Disconnect')
    server.google = () => null
    await sheetButton('Disconnect')
    expect(says('Couldn’t disconnect. Try again in a minute.')).toBe(true)
    server.google = () => ({ ok: true })
    await sheetButton('Disconnect')
    expect(says('Google Calendar disconnected')).toBe(true)
  })
})

it('says who gets the invitation', async () => {
  await open(WORKING, 'calendar')
  await press('Add a plan')
  await press('Both')
  expect(says(/^Meldee gets a Google invitation/)).toBe(true)
})

it('tells you on Home when Google has signed the hub out', async () => {
  await open({ ...WORKING, problem: 'signed_out' }, '')
  expect(screen.getByRole('link', { name: /signed the hub out/ }).getAttribute('href')).toBe('#/more')
})
