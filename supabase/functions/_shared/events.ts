/**
 * Turns Google events into hub plans and back. Plain functions with no network or database, so they can be
 * tested, and so the rules about invitations live in one place.
 */
export type Person = 'meldee' | 'jaye'
export type Owner = Person | 'both'
export const PEOPLE: Person[] = ['meldee', 'jaye']
export const otherPerson = (person: Person): Person => (person === 'meldee' ? 'jaye' : 'meldee')

/** Each person's calendar id. For someone's main calendar, that is also their email address. */
export type Calendars = Record<Person, string>

/** The parts of a Google event the hub reads. Everything may be missing. */
export interface GoogleTime {
  date?: string | null
  dateTime?: string | null
  timeZone?: string | null
}
export interface Attendee {
  email?: string
  self?: boolean
  resource?: boolean
  organizer?: boolean
  responseStatus?: string
}
export interface GoogleEvent {
  id: string
  iCalUID?: string
  status?: string
  summary?: string
  description?: string
  location?: string
  visibility?: string
  recurringEventId?: string
  originalStartTime?: GoogleTime
  start?: GoogleTime
  end?: GoogleTime
  organizer?: { email?: string; self?: boolean }
  attendees?: Attendee[]
  attendeesOmitted?: boolean
  extendedProperties?: { private?: Record<string, string> }
}

/** A row of the plans table. */
export interface PlanRow {
  id: string
  owner: Owner
  title: string
  date: string
  start_min: number | null
  end_min: number | null
  tentative: boolean
  /** 'open': change anything in the hub. 'repeat': not whose it is. 'locked': change it in Google. */
  google: 'open' | 'repeat' | 'locked' | null
}
export interface LinkRow {
  plan_id: string
  event_key: string
  /** The copy to change: the organiser's. */
  calendar_id: string
  event_id: string
}

export const TIME_ZONE = 'Europe/London'
/** Marks events the hub made, with the plan's id. Their Google id starts with it too, so a copy made in Google isn't mistaken for the plan. */
const MADE_HERE = 'homeHub'
const DAY_MS = 86_400_000
const LONGEST_TITLE = 200
/** An event with no length still needs one to be drawn. */
const SHORTEST_MINUTES = 15

/* ------------------------------------------------------------------------------------------------
 * Days and times
 * ---------------------------------------------------------------------------------------------- */
const london = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
interface Moment {
  date: string
  minute: number
}
/** A moment as the clock on the wall in London shows it. */
export function inLondon(ms: number): Moment {
  const parts = Object.fromEntries(london.formatToParts(ms).map((part) => [part.type, part.value]))
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  }
}
/** Days as text, moved by whole days. Worked out in UTC, so clock changes can't matter. */
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

interface Piece {
  date: string
  start: number | null
  end: number | null
}

/** One piece for each day the event covers, because the hub keeps a plan on one day. */
function piecesOf(event: GoogleEvent): Piece[] {
  const { start, end } = event
  if (start?.date && end?.date) {
    /* Google's all-day end is the day after the last one. */
    const pieces: Piece[] = [{ date: start.date, start: null, end: null }]
    for (let day = addDays(start.date, 1); day < end.date && pieces.length < 400; day = addDays(day, 1))
      pieces.push({ date: day, start: null, end: null })
    return pieces
  }
  const from = Date.parse(start?.dateTime ?? '')
  const to = Date.parse(end?.dateTime ?? '')
  if (Number.isNaN(from) || Number.isNaN(to)) return []
  const first = inLondon(from)
  const last = inLondon(Math.max(to, from))
  if (first.date === last.date) {
    /* No length, or a clock change in the middle that makes the end look earlier than the start. */
    const until = last.minute > first.minute ? last.minute : Math.min(first.minute + SHORTEST_MINUTES, 1440)
    return [{ date: first.date, start: first.minute, end: until }]
  }
  const pieces: Piece[] = [{ date: first.date, start: first.minute, end: 1440 }]
  for (let day = addDays(first.date, 1); day < last.date && pieces.length < 400; day = addDays(day, 1))
    pieces.push({ date: day, start: null, end: null })
  if (last.minute > 0) pieces.push({ date: last.date, start: 0, end: last.minute })
  return pieces
}

/* ------------------------------------------------------------------------------------------------
 * Whose plan it is
 * ---------------------------------------------------------------------------------------------- */
type Copies = Partial<Record<Person, GoogleEvent>>

const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase()
const isHousehold = (email: string | undefined, calendars: Calendars) =>
  PEOPLE.some((person) => same(email, calendars[person]))

/** Google gives every copy of an invitation the same iCalUID. A repeating plan's days are told apart by their date. */
export function eventKey(event: GoogleEvent): string {
  const original = event.originalStartTime
  const day = original?.dateTime ? new Date(original.dateTime).toISOString() : (original?.date ?? '')
  return `${event.iCalUID ?? event.id}|${day}`
}

/** An event with no organiser listed is the person's own. */
const isOrganiser = (event: GoogleEvent | undefined) =>
  event !== undefined && (event.organizer === undefined || event.organizer.self === true)

type Reply = 'going' | 'waiting' | 'no' | 'not invited'

/** A person's own copy knows best. Without one, the other's guest list says whether they were invited. */
function replyOf(person: Person, copies: Copies, calendars: Calendars): Reply {
  const own = copies[person]
  const theirs = copies[otherPerson(person)]
  const guest =
    own?.attendees?.find((a) => a.self || same(a.email, calendars[person])) ??
    theirs?.attendees?.find((a) => same(a.email, calendars[person]))
  if (!guest) return own ? 'going' : 'not invited'
  if (guest.responseStatus === 'declined') return 'no'
  return guest.responseStatus === 'accepted' || (own && isOrganiser(own)) ? 'going' : 'waiting'
}

export async function planId(key: string, piece = 0): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${key}|${piece}`))
  return Array.from(new Uint8Array(bytes).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('')
}

function idFromHub(event: GoogleEvent): string | null {
  const id = event.extendedProperties?.private?.[MADE_HERE] ?? ''
  return /^[0-9a-f]{24}$/.test(id) && event.id.startsWith(id) && !event.recurringEventId ? id : null
}

/** Cut by whole characters. Half an emoji is text the database refuses, which would stop the whole read. */
const shortTitle = (title = '') => Array.from(title.trim()).slice(0, LONGEST_TITLE).join('').trim()

/**
 * Both calendars' events as plans, each shown once. An invitation is on both calendars, and its copies
 * become one plan: for both people, and tentative until everyone here who is invited has accepted.
 */
export async function toPlans(
  events: Record<Person, GoogleEvent[]>,
  calendars: Calendars,
): Promise<{ plans: PlanRow[]; links: LinkRow[] }> {
  const groups = new Map<string, Copies>()
  for (const person of PEOPLE)
    for (const event of events[person]) {
      if (event.status === 'cancelled') continue
      const key = eventKey(event)
      groups.set(key, { ...groups.get(key), [person]: event })
    }

  const plans: PlanRow[] = []
  const links: LinkRow[] = []
  /* Two events can claim one plan, when moving it to the other calendar stopped halfway. The database refuses the same id twice. */
  const taken = new Set<string>()
  for (const [key, copies] of groups) {
    const replies = PEOPLE.map((person) => ({ person, reply: replyOf(person, copies, calendars) }))
    const coming = replies.filter(({ reply }) => reply === 'going' || reply === 'waiting')
    const [firstComing] = coming
    if (!firstComing) continue

    /* The organiser's copy is the one that can be changed for everybody. */
    const organiser = PEOPLE.find((person) => isOrganiser(copies[person]))
    const holder = organiser ?? PEOPLE.find((person) => copies[person])
    const event = holder && copies[holder]
    if (!holder || !event) continue

    const guests = event.attendees ?? []
    const outsiders =
      event.attendeesOmitted || guests.some((a) => !a.resource && !a.self && !isHousehold(a.email, calendars))
    const isPrivate = PEOPLE.some((person) => ['private', 'confidential'].includes(copies[person]?.visibility ?? ''))
    const pieces = piecesOf(event)
    const locked = !organiser || outsiders || isPrivate || pieces.length > 1

    for (const [index, piece] of pieces.entries()) {
      const id = (index === 0 && idFromHub(event)) || (await planId(key, index))
      if (taken.has(id)) continue
      taken.add(id)
      plans.push({
        id,
        owner: coming.length === 2 ? 'both' : firstComing.person,
        /* A private event's name never leaves Google, so it can't reach the wall or the other phone. */
        title: isPrivate ? 'Busy' : shortTitle(event.summary) || 'No title',
        date: piece.date,
        start_min: piece.start,
        end_min: piece.end,
        tentative: event.status === 'tentative' || coming.some(({ reply }) => reply === 'waiting'),
        google: locked ? 'locked' : event.recurringEventId ? 'repeat' : 'open',
      })
      links.push({ plan_id: id, event_key: key, calendar_id: calendars[holder], event_id: event.id })
    }
  }
  return { plans, links }
}

/* ------------------------------------------------------------------------------------------------
 * Hub to Google
 * ---------------------------------------------------------------------------------------------- */
const pad = (n: number) => String(n).padStart(2, '0')
/** The unused kind of time is emptied, so an all-day event can become a timed one and back. */
function timeAt(date: string, minute: number | null): GoogleTime {
  if (minute === null) return { date, dateTime: null, timeZone: null }
  const day = minute === 1440 ? addDays(date, 1) : date
  const clock = minute % 1440
  return { date: null, dateTime: `${day}T${pad(Math.floor(clock / 60))}:${pad(clock % 60)}:00`, timeZone: TIME_ZONE }
}
type Times = Pick<PlanRow, 'date' | 'start_min' | 'end_min'>
const timesOf = (plan: Times) => ({
  start: timeAt(plan.date, plan.start_min),
  end: plan.start_min === null ? timeAt(addDays(plan.date, 1), null) : timeAt(plan.date, plan.end_min),
})

/** Whose calendar a plan is kept on. One for both goes on the calendar of whoever added it, inviting the other. */
export const homeOf = (owner: Owner, changedBy: Person): Person => (owner === 'both' ? changedBy : owner)

const guestsOf = (owner: Owner, home: Person, calendars: Calendars): Attendee[] =>
  owner === 'both'
    ? [
        { email: calendars[home], responseStatus: 'accepted' },
        { email: calendars[otherPerson(home)], responseStatus: 'needsAction' },
      ]
    : []

export function newEvent(plan: PlanRow, home: Person, calendars: Calendars, eventId = plan.id) {
  return {
    id: eventId,
    status: 'confirmed',
    summary: plan.title,
    ...timesOf(plan),
    attendees: guestsOf(plan.owner, home, calendars),
    extendedProperties: { private: { [MADE_HERE]: plan.id } },
  }
}

/** Only what differs is sent, so a longer title, notes, places and reminders set in Google are kept. */
export function changesTo(event: GoogleEvent, was: PlanRow, plan: PlanRow, home: Person, calendars: Calendars) {
  const timesChanged = was.date !== plan.date || was.start_min !== plan.start_min || was.end_min !== plan.end_min
  const guestsChanged = !event.recurringEventId && was.owner !== plan.owner
  return {
    ...(was.title !== plan.title && { summary: plan.title }),
    ...(timesChanged && timesOf(plan)),
    ...(guestsChanged && { attendees: guestsOf(plan.owner, home, calendars) }),
  }
}
