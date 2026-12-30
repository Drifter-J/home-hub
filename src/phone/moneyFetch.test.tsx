// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { trackListeners } from '../../tests/units/listeners'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server, offline } = pretend
const settle = () => act(() => new Promise((drawn) => setTimeout(drawn, 20)))

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  forget = trackListeners()
  localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  history.replaceState(null, '', '/#/money')
})
afterEach(() => {
  forget()
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('doesn’t say nothing is owed before Money has ever been fetched', async () => {
  server.rows.members = { role: 'jaye' }
  server.answer = ({ table }) => (table === 'money' ? offline : undefined)
  const { default: PhoneApp } = await import('./PhoneApp')
  server.session({ user: { id: 'u1' } })
  await settle()
  render(<PhoneApp />)
  await settle()
  expect(screen.queryByText(/^Fetching your expenses/)).not.toBeNull()
  expect(screen.queryByText(/settled up|opening balance/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Add expense' })).toBeNull()
  server.answer = () => undefined
  act(() => void dispatchEvent(new Event('online')))
  await settle()
  expect(screen.queryByText('You are all settled up')).not.toBeNull()
})
