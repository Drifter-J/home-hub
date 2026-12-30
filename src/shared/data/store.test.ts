import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Store from './store'

/** Starting up and signing out, against a pretend Supabase that answers only when told to. */
type Answer = { data: unknown; error: unknown; status: number }
type OnSession = (event: string, session: { user: { id: string; email: string } } | null) => void

const fake = vi.hoisted(() => ({
  onSession: undefined as OnSession | undefined,
  /** Requests waiting for an answer, by table. */
  waiting: new Map<string, (answer: Answer) => void>(),
}))

vi.mock('@supabase/supabase-js', () => {
  const request = (table: string) => {
    const answer = new Promise<Answer>((resolve) => fake.waiting.set(table, resolve))
    const chain = Object.assign(answer, {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      gt: () => chain,
      limit: () => answer,
      maybeSingle: () => answer,
    })
    return chain
  }
  const channel = { on: () => channel, subscribe: () => channel }
  return {
    createClient: () => ({
      from: request,
      channel: () => channel,
      removeChannel: () => Promise.resolve(),
      auth: {
        onAuthStateChange: (listener: OnSession) => void (fake.onSession = listener),
        getUser: () => Promise.resolve({ data: { user: null } }),
      },
    }),
  }
})

const saved = new Map<string, string>()
const TODO = { id: 't1', list: 'shopping', title: 'Water the plants', createdAt: 1 }
const session = { user: { id: 'u1', email: 'someone@example.com' } }

const settle = () => vi.advanceTimersByTimeAsync(1)
async function start(as: typeof session | null) {
  const store = await import('./store')
  fake.onSession?.('INITIAL_SESSION', as)
  await settle()
  return store
}
async function answer(table: string, data: unknown) {
  fake.waiting.get(table)?.({ data, error: null, status: 200 })
  await settle()
}
/** The store only takes changes from a person whose account is ready. */
const isReady = (store: typeof Store) => store.updateHub((old) => old)

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  saved.clear()
  fake.waiting.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  })
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('document', { addEventListener: () => {}, hidden: false })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('starting up', () => {
  it('opens as who this was last time, without waiting for the database', async () => {
    saved.set('hub-role', 'jaye')
    expect(isReady(await start(session))).toBe(true)
  })

  it('waits for the database on a device that has never been used', async () => {
    const store = await start(session)
    expect(isReady(store)).toBe(false)
    await answer('members', { role: 'jaye' })
    expect(isReady(store)).toBe(true)
  })

  it('stops, and forgets the saved role, if the account no longer has one', async () => {
    saved.set('hub-role', 'jaye')
    const store = await start(session)
    await answer('members', null)
    expect(isReady(store)).toBe(false)
    expect(saved.has('hub-role')).toBe(false)
  })

  it('stays closed when nobody is signed in', async () => {
    saved.set('hub-role', 'jaye')
    expect(isReady(await start(null))).toBe(false)
  })
})

describe('fetching', () => {
  it('keeps asking until it has every plan, because the database sends at most 1000 at a time', async () => {
    const row = (_: unknown, i: number) => ({ id: `p${i}`, owner: 'both', title: 'Plan', date: '2027-01-14' })
    const plans = Array.from({ length: 1001 }, row)
    await start(session)
    await answer('members', { role: 'jaye' })
    await answer('settings', null)
    /* Who is who, asked for with everything else. */
    await answer('members', [])
    await answer('todos', [])
    await answer('money', [])
    await answer('groups', [])
    await answer('plans', plans.slice(0, 1000))
    await answer('plans', plans.slice(1000))
    expect(JSON.parse(saved.get('hub-data-v1') ?? '{}').plans).toHaveLength(1001)
  })
})

describe('signing out while an answer is on its way', () => {
  it('does not sign back in when the role arrives', async () => {
    saved.set('hub-role', 'jaye')
    const store = await start(session)
    fake.onSession?.('SIGNED_OUT', null)
    await settle()
    await answer('members', { role: 'jaye' })
    expect(isReady(store)).toBe(false)
    expect(saved.has('hub-role')).toBe(false)
  })

  it('does not put the household’s data back on the device', async () => {
    const store = await start(session)
    await answer('members', { role: 'jaye' })
    fake.onSession?.('SIGNED_OUT', null)
    await settle()
    await answer('settings', null)
    /* Who is who, asked for with everything else. */
    await answer('members', [])
    await answer('plans', [])
    await answer('money', [])
    await answer('groups', [])
    await answer('todos', [{ id: TODO.id, list: TODO.list, title: TODO.title, created_at: new Date(1).toISOString() }])
    expect(isReady(store)).toBe(false)
    expect(JSON.parse(saved.get('hub-data-v1') ?? '{}').todos).toEqual([])
  })
})
