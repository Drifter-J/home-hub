import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type GoogleEvent, type LinkRow, type Person, type PlanRow } from './events.ts'
import { GoogleError, type GoogleCalendar } from './google.ts'
import { sync, type Problem, type Store, type Waiting } from './sync.ts'

const calendars = { meldee: 'meldee@example.com', jaye: 'jaye@example.com' }
const NOW = Date.parse('2027-01-14T10:00:00Z')
const ID = 'a'.repeat(24)

/** A pretend Google: each calendar holds the events organised there, and guests see a copy. */
function pretendGoogle() {
  const events = new Map<string, GoogleEvent & { calendar: string }>()
  const at = (calendar: string, id: string) => `${calendar}/${id}`
  const calls: string[] = []
  const seen = (event: GoogleEvent & { calendar: string }, calendar: string): GoogleEvent => ({
    ...event,
    iCalUID: event.iCalUID ?? `${event.id}@google.com`,
    organizer: { email: event.calendar, ...(event.calendar === calendar && { self: true }) },
    attendees: event.attendees?.map((a) => ({ ...a, ...(a.email === calendar && { self: true }) })),
  })
  const google: GoogleCalendar & { fail?: GoogleError; viewOnly?: string; failRemove?: GoogleError } = {
    calendars: async () => Object.values(calendars).map((id) => ({ id, name: id, writable: id !== google.viewOnly })),
    events: async (calendar) => {
      if (google.fail) throw google.fail
      return [...events.values()]
        .filter((e) => e.status !== 'cancelled')
        .filter((e) => e.calendar === calendar || e.attendees?.some((a) => a.email === calendar))
        .map((e) => seen(e, calendar))
    },
    event: async (calendar, id) => {
      const event = events.get(at(calendar, id))
      return event && event.status !== 'cancelled' ? seen(event, calendar) : null
    },
    insert: async (calendar, event, tell) => {
      calls.push(`insert${tell ? ' and tell' : ''}`)
      const id = String(event.id)
      if (String(event.summary) === 'Refused') throw new GoogleError(400, 'invalid')
      if (events.has(at(calendar, id))) throw new GoogleError(409, 'duplicate')
      events.set(at(calendar, id), { ...event, id, calendar })
    },
    patch: async (calendar, id, changes) => {
      calls.push('patch')
      const event = events.get(at(calendar, id))
      if (!event) throw new GoogleError(404, 'notFound')
      events.set(at(calendar, id), { ...event, ...changes })
    },
    remove: async (calendar, id) => {
      calls.push('remove')
      if (google.failRemove) throw google.failRemove
      const event = events.get(at(calendar, id))
      if (event) events.set(at(calendar, id), { ...event, status: 'cancelled' })
    },
  }
  return { google, events, calls }
}

/** A pretend database that follows the same rules as google_apply and the outbox trigger. */
function pretendStore() {
  const plans = new Map<string, PlanRow>()
  const links = new Map<string, LinkRow>()
  const outbox = new Map<string, Waiting>()
  let version = 0
  let busy = false
  const state: { problem: Problem | null } = { problem: null }
  const store: Store = {
    takeTurn: async () => !busy && (busy = true),
    endTurn: async () => void (busy = false),
    calendars: async () => calendars,
    waiting: async () => [...outbox.values()],
    plan: async (id) => plans.get(id) ?? null,
    link: async (id) => links.get(id) ?? null,
    saveLink: async (link) => void links.set(link.plan_id, link),
    dropLink: async (id) => void links.delete(id),
    sent: async (item) => void (outbox.get(item.plan_id)?.version === item.version && outbox.delete(item.plan_id)),
    tryAgain: async (item) => void outbox.set(item.plan_id, { ...item, tries: item.tries + 1 }),
    linkedPlans: async (from, to) =>
      [...plans.values()].filter((p) => links.has(p.id) && p.date >= from && p.date < to).map((p) => p.id),
    apply: async (found, foundLinks, gone) => {
      if (new Set(found.map((plan) => plan.id)).size < found.length) throw new Error('The same plan twice')
      for (const id of gone.filter((g) => !outbox.has(g))) {
        plans.delete(id)
        links.delete(id)
      }
      for (const plan of found) if (!outbox.has(plan.id)) plans.set(plan.id, plan)
      for (const link of foundLinks) if (!outbox.has(link.plan_id)) links.set(link.plan_id, link)
    },
    finished: async (problem) => void (state.problem = problem),
  }
  const note = (id: string, by: Person) => {
    version += 1
    outbox.set(id, { plan_id: id, changed_by: by, version, tries: 0 })
  }
  return {
    store,
    plans,
    outbox,
    state,
    save: (change: Partial<PlanRow>, by: Person = 'jaye') => {
      const id = change.id ?? ID
      plans.set(id, { ...(plans.get(id) ?? fresh), ...change, id })
      note(id, by)
    },
    remove: (id: string, by: Person = 'jaye') => {
      plans.delete(id)
      note(id, by)
    },
  }
}
const fresh: PlanRow = {
  id: ID,
  owner: 'jaye',
  title: 'Recycling',
  date: '2027-01-18',
  start_min: null,
  end_min: null,
  tentative: false,
  google: null,
}

let g: ReturnType<typeof pretendGoogle>
let hub: ReturnType<typeof pretendStore>
const run = () => sync(hub.store, async () => g.google, NOW)
const live = (person: Person) => g.google.events(calendars[person], '', '')

beforeEach(() => {
  g = pretendGoogle()
  hub = pretendStore()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('from the hub to Google', () => {
  it('adds a plan to that person’s calendar and keeps it once in the hub', async () => {
    hub.save({ owner: 'meldee' })
    await run()
    expect((await live('meldee')).map((e) => e.summary)).toEqual(['Recycling'])
    expect(await live('jaye')).toEqual([])
    expect([...hub.plans.values()]).toEqual([{ ...fresh, owner: 'meldee', google: 'open' }])
  })
  it('sends nothing the second time', async () => {
    hub.save({})
    await run()
    g.calls.length = 0
    await run()
    expect(g.calls).toEqual([])
  })
  it('invites the other person to a plan for both, tentative until they accept', async () => {
    hub.save({ owner: 'both' })
    await run()
    expect(g.calls).toEqual(['insert and tell'])
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ id: ID, owner: 'both', tentative: true })])
    const event = g.events.get(`${calendars.jaye}/${ID}`)
    for (const guest of event?.attendees ?? []) guest.responseStatus = 'accepted'
    await run()
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ id: ID, owner: 'both', tentative: false })])
  })
  it('changes and deletes', async () => {
    hub.save({})
    await run()
    hub.save({ title: 'Bins' })
    await run()
    expect((await live('jaye')).map((e) => e.summary)).toEqual(['Bins'])
    hub.remove(ID)
    await run()
    expect(await live('jaye')).toEqual([])
    expect(hub.plans.size).toBe(0)
  })
  it('brings back a deleted plan with Undo', async () => {
    hub.save({})
    await run()
    hub.remove(ID)
    await run()
    hub.save({})
    await run()
    await run()
    expect(await live('jaye')).toHaveLength(1)
    expect([...hub.plans.keys()]).toEqual([ID])
  })
  it('hands a plan to the other person without leaving a copy, and keeps its notes', async () => {
    hub.save({})
    await run()
    const event = g.events.get(`${calendars.jaye}/${ID}`)
    if (event) event.description = 'Blue bin'
    hub.save({ owner: 'meldee' })
    await run()
    expect(await live('jaye')).toEqual([])
    expect((await live('meldee')).map((e) => e.description)).toEqual(['Blue bin'])
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ id: ID, owner: 'meldee' })])
  })
  it('finishes a hand-over that stopped before the old one was removed', async () => {
    hub.save({})
    await run()
    hub.save({ owner: 'meldee' })
    g.google.failRemove = new GoogleError(503, '')
    expect(await run()).toEqual({ busy: false, problem: 'failed' })
    delete g.google.failRemove
    expect(await run()).toEqual({ busy: false, problem: null })
    expect(await live('jaye')).toEqual([])
    expect(await live('meldee')).toHaveLength(1)
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ id: ID, owner: 'meldee' })])
  })
  it('hands over a plan that was for both', async () => {
    hub.save({ owner: 'both' })
    await run()
    hub.save({ owner: 'meldee' })
    await run()
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ id: ID, owner: 'meldee', tentative: false })])
  })
  it('takes the other person off again', async () => {
    hub.save({ owner: 'both' })
    await run()
    hub.save({ owner: 'jaye' })
    await run()
    expect(await live('meldee')).toEqual([])
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ id: ID, owner: 'jaye' })])
  })
  it('finishes the job if Google got a plan but the answer was lost', async () => {
    hub.save({})
    await g.google.insert(calendars.jaye, { id: ID, summary: 'Recycling' }, false)
    await run()
    expect(await live('jaye')).toHaveLength(1)
    expect(hub.outbox.size).toBe(0)
  })
  it('one plan Google refuses doesn’t hold up the rest, or lose the plan', async () => {
    const bad = 'b'.repeat(24)
    hub.save({ id: bad, title: 'Refused' })
    hub.save({})
    for (let i = 0; i < 3; i++) await run()
    expect(await live('jaye')).toHaveLength(1)
    expect(hub.outbox.size).toBe(0)
    expect(hub.plans.has(bad)).toBe(true)
  })
})

describe('from Google to the hub', () => {
  const theirs = (over: Partial<GoogleEvent> = {}) => {
    const event = {
      id: 'g1',
      summary: 'Dentist',
      start: { date: '2027-01-20' },
      end: { date: '2027-01-21' },
      calendar: calendars.meldee,
      ...over,
    }
    g.events.set(`${event.calendar}/${event.id}`, event)
  }
  it('adds, changes and removes', async () => {
    theirs()
    await run()
    expect([...hub.plans.values()]).toEqual([expect.objectContaining({ owner: 'meldee', title: 'Dentist' })])
    theirs({ summary: 'Dentist, moved', start: { date: '2027-01-22' }, end: { date: '2027-01-23' } })
    await run()
    expect([...hub.plans.values()].map((p) => [p.title, p.date])).toEqual([['Dentist, moved', '2027-01-22']])
    theirs({ status: 'cancelled' })
    await run()
    expect(hub.plans.size).toBe(0)
  })
  it('puts back a plan that can only be changed in Google', async () => {
    theirs({ visibility: 'private' })
    await run()
    const [plan] = hub.plans.values()
    hub.save({ id: plan?.id ?? '', title: 'Changed here' })
    await run()
    expect([...hub.plans.values()].map((p) => p.title)).toEqual(['Busy'])
    expect(g.calls).toEqual([])
  })
  it('leaves old plans, and plans never sent to Google, alone', async () => {
    hub.plans.set('old', { ...fresh, id: 'old', date: '2026-01-01', google: 'open' })
    hub.plans.set('mine', { ...fresh, id: 'mine' })
    await run()
    expect([...hub.plans.keys()]).toEqual(['old', 'mine'])
  })
})

describe('when something goes wrong', () => {
  it('changes nothing in the hub if a calendar can’t be read', async () => {
    hub.save({})
    await run()
    for (const [status, reason, problem] of [
      [404, 'notFound', 'calendar_missing'],
      [403, 'rateLimitExceeded', 'failed'],
      [503, '', 'failed'],
      [401, 'authError', 'signed_out'],
    ] as const) {
      g.google.fail = new GoogleError(status, reason)
      expect(await run()).toEqual({ busy: false, problem })
      expect(hub.state.problem).toBe(problem)
      expect(hub.plans.size).toBe(1)
    }
  })
  it('keeps going when two events claim the same plan', async () => {
    hub.save({})
    await run()
    const made = g.events.get(`${calendars.jaye}/${ID}`)
    if (made) g.events.set(`${calendars.meldee}/${ID}1`, { ...made, id: `${ID}1`, calendar: calendars.meldee })
    expect(await run()).toEqual({ busy: false, problem: null })
    expect([...hub.plans.keys()]).toEqual([ID])
  })
  it('asks Google from a day early, for the first hour of a summer day', async () => {
    const events = vi.spyOn(g.google, 'events')
    await run()
    expect(events).toHaveBeenCalledWith(calendars.meldee, '2026-12-13T00:00:00Z', '2028-01-15T00:00:00Z')
  })
  it('gives up on nothing while a calendar is view-only, and sends it once it is shared again', async () => {
    hub.save({ owner: 'meldee' })
    g.google.viewOnly = calendars.meldee
    for (let i = 0; i < 4; i++) expect(await run()).toEqual({ busy: false, problem: 'calendar_missing' })
    expect(g.calls).toEqual([])
    expect(hub.outbox.size).toBe(1)
    delete g.google.viewOnly
    expect(await run()).toEqual({ busy: false, problem: null })
    expect(await live('meldee')).toHaveLength(1)
  })
  it('keeps changes made while signed out, and sends them after', async () => {
    hub.save({})
    await sync(hub.store, () => Promise.reject(new GoogleError(400, 'invalid_grant')), NOW)
    expect(hub.state.problem).toBe('signed_out')
    expect(hub.outbox.size).toBe(1)
    await run()
    expect(await live('jaye')).toHaveLength(1)
  })
  it('sends a change made while the sync was running, and does not undo it on screen', async () => {
    hub.save({})
    await run()
    const { events } = g.google
    let once = true
    g.google.events = async (...args) => {
      const found = await events(...args)
      if (once) hub.save({ title: 'Newer' })
      once = false
      return found
    }
    await run()
    expect(hub.plans.get(ID)?.title).toBe('Newer')
    expect((await live('jaye')).map((e) => e.summary)).toEqual(['Newer'])
  })
  it('only runs one at a time, and frees its turn after a failure', async () => {
    g.google.fail = new GoogleError(503, '')
    const both = await Promise.all([run(), run()])
    expect(both.filter((r) => r.busy)).toHaveLength(1)
    expect(await run()).toMatchObject({ busy: false })
  })
})
