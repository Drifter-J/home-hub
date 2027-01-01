// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { trackListeners } from '../tests/units/listeners'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server, offline } = pretend

/** Signing in and first-time setup. The flows use a build with no accounts, so these are checked here. */
const EMAIL = 'someone@example.com'
const JAY = { user: { id: 'u1', email: EMAIL } }
const pause = () => new Promise((done) => setTimeout(done, 10))
/** Until answers have arrived and any screen they open has been loaded and drawn. */
const settle = () =>
  act(async () => {
    await pause()
    await vi.dynamicImportSettled()
    await pause()
  })
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}
const heading = () => screen.getByRole('heading', { level: 1 }).textContent

async function open(path: '/' | '/wall' | '/#/more', account: { role?: string; allowed?: string } | null) {
  history.replaceState(null, '', path)
  server.rows.members = account?.role ? { role: account.role } : null
  server.allowed = account?.allowed
  const { default: App } = await import('./App')
  const { container } = render(<App />)
  /* Nothing is drawn until it is known who this is, so the sign-in page can't flash by. */
  expect(container.innerHTML).toBe('')
  server.session(account && JAY)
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
  vi.doUnmock('./phone/PhoneApp')
})

describe('signing in', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: EMAIL } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a password' } })
  }

  it('opens the app', async () => {
    await open('/', null)
    /* The name is there in words, so the mark beside it is not read out as well. */
    expect(heading()).toBe('Home hub')
    expect(screen.queryByRole('img')).toBeNull()
    server.rows.members = { role: 'jaye' }
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('button', { name: 'Signing in…' }).hasAttribute('disabled')).toBe(true)
    server.session(JAY)
    await settle()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })

  it('empties a field with its cross, and sends nothing', async () => {
    await open('/', null)
    const signIn = vi.fn<typeof server.signIn>(server.signIn)
    server.signIn = signIn
    expect(screen.queryByRole('button', { name: /^Clear / })).toBeNull()
    fill()
    for (const name of ['Email', 'Password']) {
      await press(`Clear ${name}`)
      const field = screen.getByLabelText<HTMLInputElement>(name)
      expect(field.value).toBe('')
      expect(document.activeElement).toBe(field)
      expect(screen.queryByRole('button', { name: `Clear ${name}` })).toBeNull()
    }
    expect(signIn).not.toHaveBeenCalled()
  })

  it.each([
    ['the password is wrong', 400, 'That email or password isn’t right.'],
    ['the server is down', 500, 'Couldn’t sign in. Check the connection and try again.'],
  ])('says so when %s', async (_name, status, message) => {
    await open('/', null)
    server.signIn = () => Promise.resolve({ error: { status } })
    fill()
    await press('Sign in')
    expect(screen.getByRole('alert').textContent).toBe(message)
  })

  it('says so when there is no connection at all', async () => {
    await open('/', null)
    server.signIn = () => Promise.reject(new Error('Load failed'))
    fill()
    await press('Sign in')
    expect(screen.getByRole('alert').textContent).toBe('Couldn’t sign in. Check the connection and try again.')
  })

  it('says so each time the connection drops after the password is accepted', async () => {
    await open('/', null)
    const signIn = async () => {
      await press('Sign in')
      server.session(JAY)
      await settle()
    }
    server.answer = () => offline
    fill()
    for (const _try of ['first', 'second']) {
      await signIn()
      expect(screen.getByRole('alert').textContent).toBe('Couldn’t sign in. Check the connection and try again.')
    }
    server.answer = () => undefined
    server.rows.members = { role: 'jaye' }
    await signIn()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })
})

describe('the first time an account is used', () => {
  it('asks once who it is, then opens', async () => {
    await open('/', { allowed: 'jaye' })
    expect(heading()).toBe('Who are you?')
    expect(screen.getByRole('img', { name: 'Home hub' })).toBeTruthy()
    expect(screen.getByText(EMAIL)).toBeTruthy()
    server.rows.members = { role: 'jaye' }
    await press('Yes, I’m Jay')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })

  it('sets up the wall', async () => {
    await open('/wall', { allowed: 'wall' })
    expect(heading()).toBe('Wall screen')
    expect(screen.getByText(/can never see Money/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Set up the wall' })).toBeTruthy()
  })

  it.each([
    ['23505', 'Another account already has that one.'],
    ['42501', 'This account isn’t allowed that one.'],
    ['', 'Couldn’t set that up. Try again.'],
  ])('explains a refusal (%s)', async (code, message) => {
    await open('/', { allowed: 'jaye' })
    server.claim = () => Promise.resolve({ error: { code } })
    await press('Yes, I’m Jay')
    expect(screen.getByRole('alert').textContent).toBe(message)
  })

  it('says so when setup fails outright', async () => {
    await open('/', { allowed: 'jaye' })
    server.claim = () => Promise.reject(new Error('Load failed'))
    await press('Yes, I’m Jay')
    expect(screen.getByRole('alert').textContent).toBe('Something went wrong. Try again.')
  })

  it('lets someone else’s account be signed out', async () => {
    await open('/', { allowed: 'meldee' })
    await press('Not you? Sign out')
    expect(heading()).toBe('Home hub')
  })
})

describe('an account that can’t be used here', () => {
  it.each([
    ['/', undefined, 'Not set up yet'],
    ['/', 'wall', 'This is the wall’s account'],
    ['/wall', 'meldee', 'Wall screen'],
  ] as const)('on %s, allowed %s, is told why', async (path, allowed, title) => {
    await open(path, { allowed })
    expect(heading()).toBe(title)
    await press('Sign out')
    expect(heading()).toBe('Home hub')
  })

  it('has no address to show if the account has none', async () => {
    await open('/', null)
    server.session({ user: { id: 'u2' } })
    await settle()
    expect(screen.getByText('this account')).toBeTruthy()
    server.allowed = 'jaye'
    server.session({ user: { id: 'u3' } })
    await settle()
    expect(screen.getByText('this account')).toBeTruthy()
  })

  it('sends the wall’s account from the phone app to the wall', async () => {
    await open('/', { role: 'wall' })
    expect(heading()).toBe('This is the wall’s account')
    expect(screen.getByRole('link', { name: 'Open the wall' }).getAttribute('href')).toBe('/wall')
    await press('Sign out')
    expect(heading()).toBe('Home hub')
  })
})

describe('Settings with an account', () => {
  const addTime = () => press('Add time')

  it('says everything is shared, and signs out', async () => {
    await open('/#/more', { role: 'jaye' })
    expect(screen.getByRole('region', { name: 'Account' }).textContent).toContain('JaySigned in on this phone')
    expect(screen.getByText('Shared with Mel’s phone and the wall.')).toBeTruthy()
    await press('Sign out')
    expect(heading()).toBe('Home hub')
  })

  it('counts what is waiting, and warns before losing it', async () => {
    await open('/#/more', { role: 'jaye' })
    server.answer = () => pretend.offline
    await addTime()
    expect(screen.getByText('1 change is waiting to send')).toBeTruthy()
    expect(screen.getByText('They go when the connection is back.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign out and lose 1 unsent change' })).toBeTruthy()
    const { saveTodo } = await import('./phone/actions')
    act(() => saveTodo({ list: 'shopping', title: 'Water the plants' }, () => {}))
    expect(screen.getByText('2 changes are waiting to send')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign out and lose 2 unsent changes' })).toBeTruthy()
  })

  it('says when a change was undone', async () => {
    await open('/#/more', { role: 'jaye' })
    server.answer = ({ verb }) => (verb === 'update' ? pretend.refused : undefined)
    await addTime()
    /* Once in a message as it happens, and on the Saving card for as long as the app is open. */
    expect(screen.getAllByText('A change couldn’t be saved, so it was undone.')).toHaveLength(2)
    expect(screen.getByRole('region', { name: 'Saving' }).textContent).toBe(
      'Something wasn’t savedA change couldn’t be saved, so it was undone.',
    )
  })
})

it('downloads the screen again if the first try failed', async () => {
  let tries = 0
  vi.doMock('./phone/PhoneApp', () => {
    tries += 1
    if (tries === 1) throw new Error('Failed to fetch dynamically imported module')
    return { default: () => <p>Here at last</p> }
  })
  await open('/', { role: 'jaye' })
  expect(await screen.findByText('Here at last')).toBeTruthy()
})
