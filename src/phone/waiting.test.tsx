// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { trackListeners } from '../../tests/units/listeners'
import type { Answer } from '../../tests/units/supabase'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server, ok, offline } = pretend

/** When Settings says a change is waiting to send. A save that is over in a blink must not move the screen. */
const QUIET = ['Sign out', 'Everything is saved']
const WAITING = ['Sign out and lose 1 unsent change', '1 change is waiting to send']

const settle = (ms = 20) => act(() => vi.advanceTimersByTimeAsync(ms))
const words = () => [
  screen.getByRole('button', { name: /^Sign out/ }).textContent,
  screen.getByRole('region', { name: 'Saving' }).querySelector('p')?.textContent,
]
const addTime = () => fireEvent.click(screen.getByRole('button', { name: 'Add time' }))

/** From now on, each save waits until the test answers it, oldest first. */
function holdSaves() {
  const held: ((answer: Answer) => void)[] = []
  server.answer = ({ verb }) => (verb === 'update' ? new Promise((resolve) => held.push(resolve)) : undefined)
  return async (answer: Answer) => {
    held.shift()?.(answer)
    await settle()
  }
}
const SAVED = ok([{ id: true }])

/** Signs in and opens Settings. `changed` is after changing something, which is still on its way. */
async function open({ changed = false } = {}) {
  const { updateHub } = await import('@/shared/data/store')
  const { default: PhoneApp } = await import('./PhoneApp')
  server.session({ user: { id: 'u1' } })
  await settle()
  if (changed) updateHub((old) => ({ ...old, settings: { ...old.settings, wakeMinutes: 30 } }))
  render(<PhoneApp />)
  await settle()
}

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  server.rows.members = { role: 'jaye' }
  forget = trackListeners()
  vi.useFakeTimers()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  history.replaceState(null, '', '/#/more')
})
afterEach(() => {
  cleanup()
  forget()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('doesn’t show quick saves, however many there are in a row', async () => {
  await open()
  const answer = holdSaves()
  addTime()
  await settle(700)
  expect(words()).toEqual(QUIET)
  /* Tapped again before the first was saved, so something is unsent for longer than a second in all. */
  addTime()
  await answer(SAVED)
  await settle(700)
  expect(words()).toEqual(QUIET)
  await answer(SAVED)
  expect(words()).toEqual(QUIET)
})

it('shows a slow save until it is done', async () => {
  await open()
  const answer = holdSaves()
  addTime()
  await settle(1000)
  expect(words()).toEqual(WAITING)
  await answer(SAVED)
  expect(words()).toEqual(QUIET)
  addTime()
  await settle()
  expect(words()).toEqual(QUIET)
})

it('shows a change as soon as sending it fails, and until it has been sent', async () => {
  await open()
  const answer = holdSaves()
  addTime()
  await answer(offline)
  expect(words()).toEqual(WAITING)
  /* Trying again isn't the same as being sent. */
  addTime()
  await settle()
  expect(words()).toEqual(WAITING)
})

it('shows a change straight away when the phone knows it is offline', async () => {
  await open()
  holdSaves()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  addTime()
  await settle()
  expect(words()).toEqual(WAITING)
})

it('shows what was already waiting when Settings opens, but not the next quick save', async () => {
  const answer = holdSaves()
  await open({ changed: true })
  expect(words()).toEqual(WAITING)
  await answer(SAVED)
  expect(words()).toEqual(QUIET)
  addTime()
  await settle()
  expect(words()).toEqual(QUIET)
})
