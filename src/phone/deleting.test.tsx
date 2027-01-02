// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { trackListeners } from '../../tests/units/listeners'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server, ok, offline } = pretend

/** What can go wrong while an account is deleted. Deleting one when all is well is a flow. */
const ME = { user_id: 'u1', role: 'jaye', test: false }
const MEL = { user_id: 'u2', role: 'meldee', test: false }
const WALL = { user_id: 'u3', role: 'wall', test: false }
const TEST_MEL = { user_id: 'u4', role: 'meldee', test: true }
const FAILED = 'Couldn’t delete your account. Check the connection and try again.'
let household: object[]

/* Enough for what is already loaded. The sign-in page is fetched when first needed, so its words are waited for. */
const settle = () => act(() => new Promise((drawn) => setTimeout(drawn, 20)))
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}
const saved = () => JSON.parse(localStorage.getItem('hub-data-v1') ?? '{}') as { todos: unknown[] }

async function open(email: string | undefined = 'someone@example.com') {
  history.replaceState(null, '', '/#/more')
  const { default: PhoneApp } = await import('./PhoneApp')
  const { SignedIn } = await import('@/shared/SignedIn')
  server.session({ user: { id: 'u1', email } })
  await settle()
  render(
    <SignedIn as="phone">
      <PhoneApp />
    </SignedIn>,
  )
  await settle()
}
async function confirm() {
  await press('Delete my account')
  fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'x' } })
  await press('Delete')
}

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  forget = trackListeners()
  localStorage.clear()
  household = [ME, MEL, WALL]
  server.rows.todos = [{ id: 't', list: 'jaye', title: 'Water the plants', created_at: '2027-01-01T00:00:00Z' }]
  server.answer = ({ table, where }) => (table === 'members' ? ok(where ? household[0] : household) : undefined)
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

it.each([
  ['the server can’t be reached', null, FAILED],
  ['the server makes no sense', 'what', FAILED],
  ['Google Calendar is being updated', { done: false, reason: 'busy' }, /^Google Calendar is updating/],
])('keeps everything, and says why, when %s', async (_why, answer, words) => {
  server.account = () => answer
  await open()
  await confirm()
  expect(screen.getByRole('alert').textContent).toMatch(words)
  expect(saved().todos).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Delete' })).toHaveProperty('disabled', false)
})

it('can be tried again after something breaks', async () => {
  await open()
  server.signIn = () => Promise.reject(new Error('broken'))
  await confirm()
  expect(screen.getByRole('alert').textContent).toBe('Something went wrong. Try again.')
  expect(server.askedAccount).toEqual([])
})

it('keeps its sheet open until the server has answered', async () => {
  await open()
  let refuse = () => {}
  server.signIn = () => new Promise((answer) => (refuse = () => answer({ error: { status: 400 } })))
  await confirm()
  const close = screen.getByRole('button', { name: 'Close' })
  const escape = async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await settle()
  }
  expect(close).toHaveProperty('disabled', true)
  await escape()
  expect(screen.getByRole('dialog', { name: 'Delete your account?' })).toBeTruthy()
  refuse()
  await settle()
  expect(close).toHaveProperty('disabled', false)
  await escape()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('says what will really go when the other person has left meanwhile, before deleting more', async () => {
  await open()
  await press('Delete my account')
  expect(screen.getByText(/Mel keeps shared money/)).toBeTruthy()
  household = [ME, WALL]
  server.account = () => ({ done: false, reason: 'changed' })
  fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'x' } })
  await press('Delete')
  expect(screen.getByRole('alert').textContent).toMatch(/^Who is in the hub has changed/)
  expect(screen.getByText(/everything is deleted for good/)).toBeTruthy()
  server.account = () => ({ done: true })
  await press('Delete')
  expect(server.askedAccount).toEqual([
    { action: 'delete', everything: false },
    { action: 'delete', everything: true },
  ])
  expect(await screen.findByText('Your account has been deleted.')).toBeTruthy()
  expect(saved().todos).toEqual([])
})

it('waits until what was added offline has been sent, so the other person gets it', async () => {
  const row = { id: 'milk', list: 'shopping', title: 'Milk', created_at: '2027-01-01T00:00:00Z' }
  localStorage.setItem('hub-pending-v1', JSON.stringify([{ table: 'todos', kind: 'save', id: 'milk', row }]))
  const usual = server.answer
  server.answer = (asked) => (asked.verb === 'upsert' ? offline : usual(asked))
  await open()
  await confirm()
  expect(screen.getByRole('alert').textContent).toMatch(/^Some changes haven’t been sent yet/)
  expect(server.askedAccount).toEqual([])
  server.answer = usual
  await press('Delete')
  expect(server.rows.todos).toContainEqual(row)
  expect(server.askedAccount).toEqual([{ action: 'delete', everything: false }])
  expect(await screen.findByText('Your account has been deleted.')).toBeTruthy()
})

it('asks for the password even if the account’s address isn’t known', async () => {
  await open('')
  server.session({ user: { id: 'u1' } })
  await settle()
  server.signIn = () => Promise.resolve({ error: { status: 400 } })
  await confirm()
  expect(screen.getByRole('alert').textContent).toBe('That email or password isn’t right.')
  expect(server.askedAccount).toEqual([])
})

it('does not count a test account as someone who stays', async () => {
  household = [ME, TEST_MEL, WALL]
  await open()
  await press('Delete my account')
  expect(screen.getByText(/everything is deleted for good/)).toBeTruthy()
})

it('clears a phone whose account was deleted on another one', async () => {
  await open()
  expect(saved().todos).toHaveLength(1)
  cleanup()
  vi.resetModules()
  server.answer = ({ table }) => (table === 'members' ? ok(null) : undefined)
  await open()
  expect(saved().todos).toEqual([])
  expect(await screen.findByRole('heading', { name: 'Not set up yet' })).toBeTruthy()
})
