import {
  addDays,
  changesTo,
  homeOf,
  inLondon,
  newEvent,
  PEOPLE,
  toPlans,
  type Calendars,
  type LinkRow,
  type Person,
  type PlanRow,
} from './events.ts'
import { GoogleError, type GoogleCalendar } from './google.ts'

/** One plan somebody changed in the hub. The plan itself is read when it is sent, so the newest version goes. */
export interface Waiting {
  plan_id: string
  changed_by: Person
  version: number
  tries: number
}
export type Problem = 'signed_out' | 'calendar_missing' | 'failed'

/** What the sync needs from the database. */
export interface Store {
  takeTurn: () => Promise<boolean>
  endTurn: () => Promise<void>
  calendars: () => Promise<Calendars | null>
  waiting: () => Promise<Waiting[]>
  plan: (id: string) => Promise<PlanRow | null>
  link: (planId: string) => Promise<LinkRow | null>
  saveLink: (link: LinkRow) => Promise<void>
  dropLink: (planId: string) => Promise<void>
  /** Takes it off the list, unless the plan was changed again meanwhile. */
  sent: (item: Waiting) => Promise<void>
  tryAgain: (item: Waiting) => Promise<void>
  /** Plans that are in Google, on days from `from` up to but not including `to`. */
  linkedPlans: (from: string, to: string) => Promise<string[]>
  apply: (plans: PlanRow[], links: LinkRow[], gone: string[]) => Promise<void>
  finished: (problem: Problem | null) => Promise<void>
}

export const DAYS_BACK = 31
const DAYS_AHEAD = 366
const MOST_TRIES = 3
const MOST_ROUNDS = 3

const isRefusal = (error: unknown): error is GoogleError =>
  error instanceof GoogleError && !error.passing && !error.signedOut

async function sendOne(item: Waiting, store: Store, google: GoogleCalendar, calendars: Calendars) {
  const plan = await store.plan(item.plan_id)
  const link = await store.link(item.plan_id)
  const event = link && (await google.event(link.calendar_id, link.event_id))
  const holder = link && PEOPLE.find((person) => calendars[person] === link.calendar_id)

  if (link && event && holder) {
    const { plans } = await toPlans({ meldee: [], jaye: [], [holder]: [event] }, calendars)
    const [was] = plans
    /* Only Google can change this one. The next read puts the hub's copy back. */
    if (!was || was.google === 'locked') return
    const invited = was.owner === 'both'

    if (!plan) {
      await google.remove(link.calendar_id, event.id, invited)
      return store.dropLink(item.plan_id)
    }
    /* One for both stays where it is. One day of a repeating plan can't move to someone else. */
    const home = plan.owner === 'both' || event.recurringEventId ? holder : plan.owner
    if (home === holder) {
      const changes = changesTo(event, was, plan, home, calendars)
      if (Object.keys(changes).length > 0)
        await google.patch(link.calendar_id, event.id, changes, invited || plan.owner === 'both')
      return
    }
    /* Google can't hand an invited event over cleanly, so make a new one there, then remove the old one. */
    const copy = {
      ...newEvent(plan, home, calendars, `${plan.id}${item.version}`),
      ...(event.description && { description: event.description }),
      ...(event.location && { location: event.location }),
    }
    await insertOnce(google, calendars[home], copy, false)
    /* The link moves last, so a try that stops halfway comes back here and finishes removing the old one. */
    await google.remove(link.calendar_id, event.id, invited)
    return store.saveLink({ plan_id: plan.id, event_key: '', calendar_id: calendars[home], event_id: copy.id })
  }

  if (!plan) return link ? store.dropLink(item.plan_id) : undefined

  /* New to Google, or deleted there while it was being changed here: the change wins. */
  const home = homeOf(plan.owner, item.changed_by)
  const tell = plan.owner === 'both'
  let id = plan.id
  try {
    await google.insert(calendars[home], newEvent(plan, home, calendars, id), tell)
  } catch (error) {
    if (!(error instanceof GoogleError) || error.status !== 409) throw error
    if (await google.event(calendars[home], id)) {
      /* It got there last time, but we never heard back. */
      const { id: _same, ...body } = newEvent(plan, home, calendars, id)
      await google.patch(calendars[home], id, body, tell)
    } else {
      /* A deleted event keeps its id, so a plan brought back with Undo needs a new one. */
      id = `${plan.id}${item.version}`
      await insertOnce(google, calendars[home], newEvent(plan, home, calendars, id), tell)
    }
  }
  await store.saveLink({ plan_id: plan.id, event_key: '', calendar_id: calendars[home], event_id: id })
}

/** An id that is already taken means an earlier try worked. */
async function insertOnce(google: GoogleCalendar, calendar: string, event: ReturnType<typeof newEvent>, tell: boolean) {
  try {
    await google.insert(calendar, event, tell)
  } catch (error) {
    if (!(error instanceof GoogleError) || error.status !== 409) throw error
  }
}

/**
 * Sends what people changed in the hub. One plan Google refuses doesn't hold up the others.
 *
 * A calendar that is no longer shared, or is view-only, refuses every plan. That is not the plans' fault, so
 * nothing is sent and nothing is given up on until both calendars can be changed again.
 */
async function send(waiting: Waiting[], store: Store, google: GoogleCalendar, calendars: Calendars) {
  if (waiting.length === 0) return
  const shared = await google.calendars()
  if (!PEOPLE.every((person) => shared.some((c) => c.id === calendars[person] && c.writable)))
    throw new GoogleError(403, 'calendar not shared for changes')
  for (const item of waiting) {
    try {
      await sendOne(item, store, google, calendars)
      await store.sent(item)
    } catch (error) {
      if (!isRefusal(error)) throw error
      if (item.tries + 1 >= MOST_TRIES) await store.sent(item)
      else await store.tryAgain(item)
    }
  }
}

/** Reads both calendars and makes the hub match. If either can't be read, nothing is changed. */
async function read(store: Store, google: GoogleCalendar, calendars: Calendars, now: number) {
  const today = inLondon(now).date
  const from = addDays(today, -DAYS_BACK)
  const to = addDays(today, DAYS_AHEAD)
  /* Asked from a day early: in summer London's first day starts at 23:00 UTC the day before. */
  const [meldee, jaye] = await Promise.all(
    PEOPLE.map((person) => google.events(calendars[person], `${addDays(from, -1)}T00:00:00Z`, `${to}T00:00:00Z`)),
  )
  const found = await toPlans({ meldee: meldee ?? [], jaye: jaye ?? [] }, calendars)
  const inRange = new Set(found.plans.filter((plan) => plan.date >= from && plan.date < to).map((plan) => plan.id))
  const plans = found.plans.filter((plan) => inRange.has(plan.id))
  const links = found.links.filter((link) => inRange.has(link.plan_id))
  const gone = (await store.linkedPlans(from, to)).filter((id) => !inRange.has(id))
  await store.apply(plans, links, gone)
}

export type Result = { busy: true } | { busy: false; problem: Problem | null }

/** The hub's changes go first, so reading Google back can never undo them. */
export async function sync(store: Store, connect: () => Promise<GoogleCalendar>, now = Date.now()): Promise<Result> {
  if (!(await store.takeTurn())) return { busy: true }
  let problem: Problem | null = null
  try {
    const calendars = await store.calendars()
    if (!calendars) return { busy: false, problem: null }
    const google = await connect()
    /* Go round again if someone changed a plan while this was running. */
    for (let round = 0; round < MOST_ROUNDS; round++) {
      await send(await store.waiting(), store, google, calendars)
      await read(store, google, calendars, now)
      if (!(await store.waiting()).some((item) => item.tries === 0)) break
    }
    await store.finished(null)
  } catch (error) {
    if (error instanceof GoogleError && error.signedOut) problem = 'signed_out'
    else if (error instanceof GoogleError && (error.status === 404 || error.status === 403) && !error.passing)
      problem = 'calendar_missing'
    else problem = 'failed'
    console.error('Google sync stopped:', error instanceof GoogleError ? error.message : problem)
    await store.finished(problem)
  } finally {
    await store.endTurn()
  }
  return { busy: false, problem }
}
