// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { trackListeners } from '../../tests/units/listeners'

const pretend = await vi.hoisted(() => import('../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server } = pretend

let forget = () => {}
const settle = () => act(() => new Promise((drawn) => setTimeout(drawn, 20)))
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  forget = trackListeners()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  history.replaceState(null, '', '/#/todos')
})
afterEach(() => {
  cleanup()
  forget()
  vi.restoreAllMocks()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('says when Undo can’t be kept on a full phone, and leaves the to-do as it was', async () => {
  server.rows.members = { role: 'jaye' }
  server.rows.todos = [{ id: 'a', list: 'shopping', title: 'Eggs', created_at: new Date(1000).toISOString() }]
  await import('@/shared/data/store')
  server.session({ user: { id: 'u1' } })
  await settle()
  const { default: PhoneApp } = await import('./PhoneApp')
  render(<PhoneApp />)
  await press('Tick off Eggs')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  await press('Undo')
  expect(screen.queryByText('Couldn’t save on this phone')).not.toBeNull()
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  expect(server.rows.todos).toMatchObject([{ id: 'a', done_at: expect.any(String) }])
})
