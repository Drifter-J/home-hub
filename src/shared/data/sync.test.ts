// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { trackListeners } from '../../../tests/units/listeners'
import type { Answer, Asked } from '../../../tests/units/supabase'
import type { Group, HubData, MoneyEntry, Todo } from './types'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server, ok, offline, refused } = pretend

/** Sharing changes with the other phone and the wall, against a pretend Supabase. */
const JAY = { user: { id: 'u1', email: 'someone@example.com' } }
const todo = (id: string, title = id): Todo => ({ id, list: 'shopping', title, createdAt: 1000 })
const row = (id: string, title = id) => ({ id, list: 'shopping', title, created_at: new Date(1000).toISOString() })
const retried = 15_000

const settle = (ms = 1) => act(() => vi.advanceTimersByTimeAsync(ms))
/** What a screen using this hook would show now. */
const now = <T>(hook: () => T): T => renderHook(hook).result.current

async function load() {
  const store = await import('./store')
  const titles = () => now(() => store.useHub((d) => d.todos)).map((t) => t.title)
  const add = (item: Todo) => {
    let kept = false
    act(() => void (kept = store.updateHub((old) => ({ ...old, todos: [...old.todos, item] }))))
    return kept
  }
  const remove = (id: string) =>
    act(() => void store.updateHub((old) => ({ ...old, todos: old.todos.filter((t) => t.id !== id) })))
  const sent = () => server.asked.filter((asked) => asked.verb !== 'select')
  return { store, titles, add, remove, sent }
}

/** Opens the app signed in, with the role its account has. */
async function open(role: string | null = 'jaye', todos: unknown[] = []) {
  const app = await load()
  server.rows.members = role && { role }
  server.rows.todos = todos
  server.session(JAY)
  await settle()
  return app
}

/** An answer that comes when the test says so. */
function later() {
  let give = (_answer: Answer) => {}
  const answer = new Promise<Answer>((resolve) => (give = resolve))
  return { answer, give }
}
const only = (table: string, verb: Asked['verb'], answer: Answer | Promise<Answer>) => (asked: Asked) =>
  asked.table === table && asked.verb === verb ? answer : undefined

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
  vi.restoreAllMocks()
})

describe('who added a money entry', () => {
  const columns = { kind: 'payment', date: '2027-01-14', pence: 500, from_person: 'jaye' }
  const saved = { ...columns, id: 'm', created_at: new Date(1000).toISOString(), created_by: 'u2' }
  it('is worked out from the household’s accounts, and not sent back', async () => {
    const { store, sent } = await load()
    server.rows.money = [saved]
    /* The app asks for its own role first, then for everyone's. */
    let asked = 0
    server.answer = ({ table }) => {
      if (table !== 'members') return undefined
      asked += 1
      return ok(asked === 1 ? { role: 'jaye' } : [{ user_id: 'u2', role: 'meldee' }])
    }
    server.session(JAY)
    await settle()
    const money = now(() => store.useHub((d) => d.money))
    expect(money.map((entry) => entry.addedBy)).toEqual(['mel'])
    act(() => void store.updateHub((old) => ({ ...old, money: old.money.map((e) => ({ ...e, pence: 600 })) })))
    await settle()
    expect(sent()).toHaveLength(1)
    expect(sent()[0]?.row).toMatchObject({ id: 'm', pence: 600 })
    expect(sent()[0]?.row).not.toHaveProperty('added_by')
  })
})

describe('sending changes', () => {
  it('sends a change as soon as it is made', async () => {
    const { store, add, sent } = await open()
    expect(add(todo('a'))).toBe(true)
    expect(now(store.useSync).waiting).toBe(1)
    await settle()
    expect(now(store.useSync)).toEqual({ waiting: 0, heldUp: false, problem: null, refused: 0 })
    expect(sent()).toMatchObject([{ table: 'todos', verb: 'upsert', row: { id: 'a' } }])
  })

  it('sends settings to the one row that holds them', async () => {
    const { store, sent } = await open()
    act(() => void store.updateHub((old) => ({ ...old, settings: { ...old.settings, wakeMinutes: 30 } })))
    await settle()
    expect(sent()).toMatchObject([{ table: 'settings', verb: 'update', row: { wake_minutes: 30 } }])
  })

  it('sends nothing when nothing changed', async () => {
    const { store, sent } = await open()
    expect(store.updateHub((old) => ({ ...old }))).toBe(true)
    await settle()
    expect(sent()).toEqual([])
  })

  it('keeps a change made offline and tries again', async () => {
    const { store, titles, add } = await open()
    server.answer = only('todos', 'upsert', offline)
    add(todo('a'))
    await settle()
    expect(now(store.useSync).waiting).toBe(1)
    expect(titles()).toEqual(['a'])
    server.answer = () => undefined
    await settle(retried)
    expect(now(store.useSync).waiting).toBe(0)
  })

  it('keeps a change when asking fails outright', async () => {
    const { store, add } = await open()
    server.answer = (asked) => {
      if (asked.verb === 'upsert') throw new Error('Load failed')
      return undefined
    }
    add(todo('a'))
    await settle()
    expect(now(store.useSync).waiting).toBe(1)
  })

  it('sends what was waiting when the app was closed', async () => {
    const change = { table: 'todos', kind: 'save', id: 'a', row: row('a') }
    localStorage.setItem('hub-pending-v1', JSON.stringify([change]))
    const { sent } = await open()
    expect(sent()).toMatchObject([{ table: 'todos', verb: 'upsert', row: { id: 'a' } }])
  })

  it.each(['{oops', '{"not":"a list"}'])(
    'starts with an empty queue if the saved one is damaged: %s',
    async (saved) => {
      localStorage.setItem('hub-pending-v1', saved)
      const { store } = await open()
      expect(now(store.useSync).waiting).toBe(0)
    },
  )

  it.each([
    ['the database says no', 'refused'],
    ['the row rules quietly save nothing', 'nothing'],
  ])('undoes a change and says so when %s', async (_name, how) => {
    const { store, titles, add } = await open('jaye', [row('old')])
    server.answer = only('todos', 'upsert', how === 'refused' ? refused : ok(null))
    add(todo('a'))
    expect(titles()).toEqual(['old', 'a'])
    await settle()
    expect(titles()).toEqual(['old'])
    expect(now(store.useSync)).toEqual({
      waiting: 0,
      heldUp: false,
      problem: 'A change couldn’t be saved, so it was undone.',
      refused: 1,
    })
  })
})

describe('a full phone', () => {
  /** The phone has no room left for anything saved under these names. */
  const full = (...names: string[]) => {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, name, value) {
      if (names.includes(name)) throw new Error('full')
      setItem.call(this, name, value)
    })
  }

  it('refuses a change it can’t keep until it is sent, and leaves what was waiting alone', async () => {
    const { store, titles, add, sent } = await open()
    server.answer = only('todos', 'upsert', offline)
    add(todo('a'))
    await settle()
    const tries = sent().length
    const waiting = localStorage.getItem('hub-pending-v1')
    full('hub-pending-v1')
    expect(add(todo('b'))).toBe(false)
    await settle()
    expect(titles()).toEqual(['a'])
    expect(now(store.useSync).waiting).toBe(1)
    expect(localStorage.getItem('hub-pending-v1')).toBe(waiting)
    expect(sent()).toHaveLength(tries)
  })

  it('still shows a change after a restart offline when only the copy had no room for it', async () => {
    const { add } = await open()
    server.answer = () => offline
    full('hub-data-v1')
    expect(add(todo('a'))).toBe(true)
    await settle()
    vi.resetModules()
    const { titles } = await load()
    expect(titles()).toEqual(['a'])
  })
})

describe('an expense saved again into a group made after it', () => {
  const shares = { mel: 1600, jay: 1600 }
  const facts = {
    title: 'Ramen',
    date: '2027-01-14',
    createdAt: 1,
    pence: 3200,
    paidBy: 'jay',
    currency: 'JPY',
  } as const
  const ramen: MoneyEntry = { ...facts, kind: 'expense', id: 'm', shares }
  const trip: Group = { id: 'g', name: 'Japan', currency: 'JPY', createdAt: 1 }

  /** Each call is one save on this phone, with no connection. */
  async function offlineWith(groups: unknown[] = []) {
    const app = await load()
    server.rows.members = { role: 'jaye' }
    server.rows.groups = groups
    server.session(JAY)
    await settle()
    server.answer = () => offline
    const save = (change: Partial<HubData>) => {
      let kept = false
      act(() => void (kept = app.store.updateHub((old) => ({ ...old, ...change }))))
      return kept
    }
    const money = () => now(() => app.store.useHub((d) => d.money))
    return { ...app, save, money }
  }
  const inTrip = { ...ramen, group: 'g' }

  it('is refused while it would be sent before the group, and saved once both have arrived', async () => {
    const { store, save, money } = await offlineWith()
    expect(save({ money: [ramen] })).toBe(true)
    expect(save({ groups: [trip] })).toBe(true)
    /* Still a new group, whatever else is done to it before it is sent. */
    expect(save({ groups: [{ ...trip, name: 'Tokyo' }] })).toBe(true)
    expect(save({ groups: [] })).toBe(true)
    expect(save({ groups: [trip] })).toBe(true)
    expect(save({ money: [inTrip] })).toBe(false)
    expect(money()).toEqual([ramen])
    expect(now(store.useSync)).toEqual({ waiting: 2, heldUp: false, problem: null, refused: 0 })
    server.answer = () => undefined
    await settle(retried)
    expect(save({ money: [inTrip] })).toBe(true)
    await settle()
    expect(server.rows.money).toMatchObject([{ id: 'm', group_id: 'g' }])
    expect(now(store.useSync)).toEqual({ waiting: 0, heldUp: false, problem: null, refused: 0 })
  })

  it('is saved when the group was only renamed, as the database has it already', async () => {
    const { save, money } = await offlineWith([{ ...trip, created_at: new Date(1).toISOString() }])
    expect(save({ money: [ramen] })).toBe(true)
    expect(save({ groups: [{ ...trip, name: 'Tokyo' }] })).toBe(true)
    expect(save({ money: [inTrip] })).toBe(true)
    expect(money()).toEqual([inTrip])
  })
})

describe('sending a delete', () => {
  it('removes the row', async () => {
    const { store, remove, sent } = await open('jaye', [row('a')])
    remove('a')
    await settle()
    expect(sent()).toMatchObject([{ table: 'todos', verb: 'delete' }])
    expect(now(store.useSync)).toEqual({ waiting: 0, heldUp: false, problem: null, refused: 0 })
  })

  it('is happy if the other phone already deleted it', async () => {
    const { store, remove } = await open('jaye', [row('a')])
    server.rows.todos = []
    server.answer = only('todos', 'delete', ok([]))
    remove('a')
    await settle()
    expect(now(store.useSync)).toEqual({ waiting: 0, heldUp: false, problem: null, refused: 0 })
  })

  it('brings the item back if the row rules kept it', async () => {
    const { store, titles, remove } = await open('jaye', [row('a')])
    server.answer = only('todos', 'delete', ok([]))
    remove('a')
    await settle()
    expect(titles()).toEqual(['a'])
    expect(now(store.useSync).problem).toMatch('undone')
  })

  it('tries again if it can’t tell whether the row is still there', async () => {
    const { store, remove } = await open('jaye', [row('a')])
    server.answer = ({ verb }) => (verb === 'delete' ? ok([]) : offline)
    remove('a')
    await settle()
    expect(now(store.useSync)).toEqual({ waiting: 1, heldUp: true, problem: null, refused: 0 })
  })
})

describe('fetching everything', () => {
  it('shows what the database has, without any damaged rows', async () => {
    const { store, titles } = await load()
    Object.assign(server.rows, { members: { role: 'jaye' }, todos: [row('a'), { id: 'bad' }], plans: null })
    server.rows.settings = { wall_times: [], wake_minutes: 30 }
    server.session(JAY)
    await settle()
    expect(titles()).toEqual(['a'])
    expect(now(() => store.useHub((d) => d.plans))).toEqual([])
    expect(now(() => store.useHub((d) => d.settings))).toEqual({ wallTimes: [], wakeMinutes: 30 })
  })

  it('keeps the copy on this device if any part fails', async () => {
    const { titles } = await open('jaye', [row('a')])
    server.rows.todos = []
    server.answer = only('plans', 'select', offline)
    dispatchEvent(new Event('online'))
    await settle()
    expect(titles()).toEqual(['a'])
  })

  it('keeps a change that was saved while the fetch was on its way', async () => {
    const { titles, add } = await open()
    const slow = later()
    /* Once the change is saved it fetches again, to be sure. Until that answers, the first fetch is what shows. */
    const fetches = [slow.answer, later().answer]
    server.answer = (asked) => (asked.table === 'todos' && asked.verb === 'select' ? fetches.shift() : undefined)
    dispatchEvent(new Event('online'))
    await settle()
    add(todo('mine'))
    await settle()
    slow.give(ok([row('theirs')]))
    await settle()
    expect(titles()).toEqual(['theirs', 'mine'])
  })

  it('shows what the other phone did when our save is answered while the fetch is on its way', async () => {
    const { titles, add } = await open()
    const slow = later()
    let saved = ok(null)
    server.answer = (asked) => {
      if (asked.verb !== 'upsert') return undefined
      saved = pretend.usual(asked)
      return slow.answer
    }
    add(todo('a', 'mine'))
    await settle()
    server.rows.todos = [row('a', 'theirs')]
    slow.give(saved)
    dispatchEvent(new Event('online'))
    await settle()
    expect(titles()).toEqual(['theirs'])
  })

  it('keeps to the newer fetch when an older one answers last', async () => {
    const { titles, add } = await open()
    const [older, save] = [later(), later()]
    const fetches = [older.answer]
    server.answer = (asked) => {
      if (asked.table === 'todos' && asked.verb === 'select') return fetches.shift()
      return asked.verb === 'upsert' ? save.answer : undefined
    }
    dispatchEvent(new Event('online'))
    await settle()
    add(todo('a', 'mine'))
    await settle()
    server.rows.todos = [row('a', 'theirs')]
    save.give(ok([{ id: 'a' }]))
    await settle()
    expect(titles()).toEqual(['theirs'])
    older.give(ok([]))
    await settle()
    expect(titles()).toEqual(['theirs'])
  })

  it.each([
    ['back in front', false, 1],
    ['put away', true, 0],
  ])('happens when the app is %s: %s', async (_name, hidden, times) => {
    await open()
    server.asked.length = 0
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(server.asked.filter((asked) => asked.table === 'todos')).toHaveLength(times)
  })

  it('does nothing for an account that has no role yet', async () => {
    await open(null)
    server.asked.length = 0
    dispatchEvent(new Event('online'))
    await settle()
    expect(server.asked).toEqual([])
  })

  it('does nothing when nobody is signed in', async () => {
    await load()
    server.session(null)
    await settle()
    dispatchEvent(new Event('online'))
    await settle()
    expect(server.asked).toEqual([])
  })

  it('doesn’t use a copy of Money from before there were currencies, as yen would look like pounds', async () => {
    const shares = { mel: 1600, jay: 1600 }
    const ramen = { kind: 'expense', id: 'm', title: 'Ramen', date: '2027-01-14', createdAt: 1, pence: 3200, shares }
    const money = [{ ...ramen, paidBy: 'jay' }]
    const starts = async () => {
      vi.resetModules()
      const app = await load()
      return {
        ...app,
        known: () => now(app.store.useMoneyKnown),
        count: now(() => app.store.useHub((d) => d.money)).length,
      }
    }
    localStorage.setItem('hub-data-v1', JSON.stringify({ money, groups: [] }))
    const current = await starts()
    expect([current.known(), current.count]).toEqual([true, 1])
    localStorage.setItem('hub-data-v1', JSON.stringify({ money }))
    const old = await starts()
    expect([old.known(), old.count]).toEqual([false, 0])
    /* A change saved before Money arrives, and a restart, don't make the empty list look like the real one. */
    server.rows.members = { role: 'jaye' }
    server.answer = only('money', 'select', offline)
    server.session(JAY)
    await settle()
    old.add(todo('a'))
    expect(old.known()).toBe(false)
    expect((await starts()).known()).toBe(false)
    server.answer = () => undefined
    server.session(JAY)
    await settle()
    expect(now((await import('./store')).useMoneyKnown)).toBe(true)
  })

  it('asks for groups only after the entries, so none can arrive without the group it is in', async () => {
    const money = later()
    server.answer = only('money', 'select', money.answer)
    await open()
    const tables = () => server.asked.map((asked) => asked.table)
    expect(tables()).toContain('money')
    expect(tables()).not.toContain('groups')
    money.give(ok([]))
    await settle()
    expect(tables()).toContain('groups')
  })

  it('never asks for Money on the wall, which can’t change anything either', async () => {
    const { store, add } = await open('wall')
    expect(server.asked.map((asked) => asked.table)).toContain('todos')
    expect(server.asked.map((asked) => asked.table)).not.toContain('money')
    expect(server.asked.map((asked) => asked.table)).not.toContain('groups')
    expect(add(todo('a'))).toBe(false)
    expect(now(store.useMe)).toBeNull()
  })
})

describe('adding to a group the other phone has just deleted', () => {
  it('keeps every entry, in Home, and says so', async () => {
    const { store, sent } = await open()
    server.answer = ({ table, verb, row: asked }) =>
      table === 'money' && verb === 'upsert' && (asked as { group_id: string | null }).group_id
        ? { data: null, error: { code: '23503' }, status: 409 }
        : undefined
    const from = { kind: 'payment', id: 'p', date: '2027-01-14', createdAt: 1, from: 'jay' } as const
    const paid = { ...from, pence: 3200, currency: 'JPY', group: 'gone' } as const
    act(() => void store.updateHub((old) => ({ ...old, money: [paid, { ...paid, id: 'q', pence: 500 }] })))
    await settle()
    expect(sent().map((asked) => asked.row)).toMatchObject([
      { group_id: 'gone' },
      { group_id: null, pence: 3200, currency: 'JPY' },
      { group_id: 'gone' },
      { group_id: null, pence: 500, currency: 'JPY' },
    ])
    expect(now(store.useSync)).toEqual({
      waiting: 0,
      heldUp: false,
      problem: expect.stringContaining('is now in Home'),
      refused: 0,
    })
  })
})

describe('live updates', () => {
  it('shows what the other phone adds and deletes', async () => {
    const { titles } = await open()
    act(() => void server.live('todos', { eventType: 'INSERT', new: row('a') }))
    expect(titles()).toEqual(['a'])
    act(() => void server.live('todos', { eventType: 'INSERT', new: { title: 'no id' } }))
    expect(titles()).toEqual(['a'])
    act(() => void server.live('todos', { eventType: 'DELETE', old: { id: 'a' } }))
    expect(titles()).toEqual([])
  })

  it('lets our own unsent change win for now', async () => {
    const { store, titles, add } = await open()
    server.answer = () => offline
    add(todo('a', 'mine'))
    act(() => void store.updateHub((old) => ({ ...old, settings: { ...old.settings, wakeMinutes: 30 } })))
    await settle()
    act(() => {
      server.live('todos', { eventType: 'UPDATE', new: row('a', 'theirs') })
      server.live('settings', { eventType: 'UPDATE', new: { wake_minutes: 5 } })
    })
    expect(titles()).toEqual(['mine'])
    expect(now(() => store.useHub((d) => d.settings.wakeMinutes))).toBe(30)
  })

  it('keeps what the other phone did while our own change was being saved', async () => {
    const { titles, add } = await open()
    const slow = later()
    let saved = ok(null)
    server.answer = (asked) => {
      if (asked.verb !== 'upsert') return undefined
      saved = pretend.usual(asked)
      return slow.answer
    }
    add(todo('a'))
    await settle()
    server.rows.todos = []
    act(() => void server.live('todos', { eventType: 'DELETE', old: { id: 'a' } }))
    slow.give(saved)
    await settle()
    expect(titles()).toEqual([])
  })

  it('tries again when the fetch for what the other phone did fails', async () => {
    const { titles, add } = await open()
    const save = later()
    const fetches = [offline]
    server.answer = (asked) => {
      if (asked.table === 'todos' && asked.verb === 'select') return fetches.shift()
      return asked.verb === 'upsert' ? save.answer : undefined
    }
    add(todo('a'))
    await settle()
    act(() => void server.live('todos', { eventType: 'DELETE', old: { id: 'a' } }))
    save.give(ok([{ id: 'a' }]))
    await settle()
    expect(titles()).toEqual(['a'])
    await settle(retried)
    expect(titles()).toEqual([])
  })

  it('doesn’t fetch again when what arrives is our own change coming back', async () => {
    const { add, remove } = await open()
    const slow = [later(), later()]
    const answers = slow.map((one) => one.answer)
    server.answer = (asked) => (asked.verb === 'upsert' || asked.verb === 'delete' ? answers.shift() : undefined)
    server.asked.length = 0
    add(todo('a'))
    await settle()
    /* The database writes a time its own way. */
    const echo = { ...row('a'), created_at: '1970-01-01T00:00:01+00:00' }
    act(() => void server.live('todos', { eventType: 'INSERT', new: echo }))
    slow[0]?.give(ok([{ id: 'a' }]))
    await settle()
    remove('a')
    await settle()
    act(() => void server.live('todos', { eventType: 'DELETE', old: { id: 'a' } }))
    slow[1]?.give(ok([{ id: 'a' }]))
    await settle()
    expect(server.asked.filter((asked) => asked.verb === 'select')).toEqual([])
  })

  it('keeps a wall time that ends before it starts, as someone may be halfway through changing it', async () => {
    const { store } = await open()
    const halfway = [{ from: 1200, to: 1140 }]
    act(() => void store.updateHub((old) => ({ ...old, settings: { ...old.settings, wallTimes: halfway } })))
    await settle()
    act(() => void server.live('settings', { new: server.rows.settings }))
    expect(now(() => store.useHub((d) => d.settings.wallTimes))).toEqual(halfway)
  })

  it('takes new settings, but not damaged ones', async () => {
    const { store } = await open()
    const minutes = () => now(() => store.useHub((d) => d.settings.wakeMinutes))
    act(() => void server.live('settings', { new: { wall_times: [], wake_minutes: 5 } }))
    expect(minutes()).toBe(5)
    act(() => void server.live('settings', { new: null }))
    expect(minutes()).toBe(5)
  })

  it('fetches again after the connection drops and comes back', async () => {
    const { titles } = await open()
    server.connection('SUBSCRIBED')
    await settle()
    server.rows.todos = [row('missed')]
    server.connection('CHANNEL_ERROR')
    await settle()
    expect(titles()).toEqual([])
    server.connection('SUBSCRIBED')
    await settle()
    expect(titles()).toEqual(['missed'])
  })
})

describe('who this is', () => {
  it('opens offline as who it was last time', async () => {
    localStorage.setItem('hub-role', 'meldee')
    const { store } = await load()
    server.answer = () => offline
    server.session(JAY)
    await settle()
    expect(now(store.useMe)).toBe('mel')
    expect(now(store.useEmail)).toBe('someone@example.com')
  })

  it('asks for sign-in if it is offline and was never used', async () => {
    const { store } = await load()
    server.answer = () => offline
    server.session(JAY)
    await settle()
    expect(now(store.useAuth)).toEqual({ status: 'signedOut', cutOff: true })
  })

  describe('when the connection drops during a first sign-in', () => {
    const dropped = async () => {
      const app = await load()
      server.rows.members = { role: 'jaye' }
      server.answer = only('members', 'select', offline)
      server.session(JAY)
      await settle()
      expect(now(app.store.useAuth)).toEqual({ status: 'signedOut', cutOff: true })
      server.answer = () => undefined
      return app
    }

    it('opens when they sign in again', async () => {
      const { store } = await dropped()
      server.session(JAY)
      await settle()
      expect(now(store.useAuth)).toEqual({ status: 'ready', role: 'jay' })
    })

    it('opens by itself once the connection is back', async () => {
      const { store } = await dropped()
      dispatchEvent(new Event('online'))
      await settle()
      expect(now(store.useAuth)).toEqual({ status: 'ready', role: 'jay' })
    })
  })

  it('carries on when the same sign-in is renewed', async () => {
    await open()
    server.asked.length = 0
    server.session({ user: { id: JAY.user.id } })
    await settle()
    expect(server.asked).toEqual([])
  })

  it('forgets what someone may be if they sign out before it is known', async () => {
    let answer = () => {}
    server.userKnown = () => new Promise<void>((resolve) => (answer = resolve))
    const { store } = await open(null)
    server.session(null)
    await settle()
    answer()
    await settle()
    expect(now(store.useAuth)).toEqual({ status: 'signedOut' })
  })

  it('listens once, even if the role is confirmed again', async () => {
    const { store } = await open()
    await act(() => store.claimRole('jay'))
    expect(server.channels).toBe(1)
  })

  it('asks for a role by the name the database stores', async () => {
    const { store } = await open(null)
    const wanted: unknown[] = []
    server.claim = (role) => {
      wanted.push(role)
      return Promise.resolve({ error: null })
    }
    await act(() => store.claimRole('mel'))
    await act(() => store.claimRole('wall'))
    expect(wanted).toEqual(['meldee', 'wall'])
  })

  it('stays signed out if that happens while a role is being taken', async () => {
    const { store } = await open(null)
    server.session(null)
    await settle()
    await act(() => store.claimRole('jay'))
    expect(now(store.useAuth)).toEqual({ status: 'signedOut' })
    expect(now(store.useMe)).toBeNull()
  })
})

describe('without online accounts', () => {
  beforeEach(() => vi.stubEnv('VITE_LOCAL_ONLY', '1'))

  it('has nothing to sign in to', async () => {
    const { store } = await load()
    expect(await store.signIn('someone@example.com', 'x')).toBeNull()
    expect(await store.claimRole('jay')).toBeNull()
    expect(await store.deleteAccount('x', true)).toBeNull()
    await store.signOut()
    expect(now(store.useAuth)).toEqual({ status: 'local' })
  })

  it('says when a change can’t be kept, because storage is full or blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    await load()
    const { savePlan } = await import('@/phone/actions')
    const say = vi.fn<(text: string, how?: (() => void) | 'failed') => void>()
    act(() => savePlan({ owner: 'jay', title: 'Dentist', date: '2027-01-14' }, say, 'Plan added'))
    expect(say.mock.calls).toEqual([['Couldn’t save on this phone', 'failed']])
  })
})
