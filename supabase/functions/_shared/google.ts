import type { GoogleEvent } from './events.ts'

/** Talks to Google. Nothing here is logged with addresses, event names or keys in it. */
export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
]
const API = 'https://www.googleapis.com/calendar/v3'
const TOKEN = 'https://oauth2.googleapis.com/token'
const WAIT_MS = 20_000

export class GoogleError extends Error {
  status: number
  reason: string
  constructor(status: number, reason: string) {
    super(`Google answered ${status} ${reason}`)
    this.status = status
    this.reason = reason
  }
  /** Worth trying again later: Google is busy or down, or there was no answer. */
  get passing() {
    return this.status === 0 || this.status === 429 || this.status >= 500 || /ratelimit|quota/i.test(this.reason)
  }
  /** The sign-in was taken away or has run out. */
  get signedOut() {
    return this.status === 401 || this.reason === 'invalid_grant'
  }
}

type Fields = Record<string, unknown>
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null

function reasonIn(body: unknown): string {
  if (!isFields(body)) return ''
  if (typeof body.error === 'string') return body.error
  const errors = isFields(body.error) && Array.isArray(body.error.errors) ? body.error.errors : []
  const first: unknown = errors[0]
  return isFields(first) && typeof first.reason === 'string' ? first.reason : ''
}

async function ask(url: string, init: RequestInit): Promise<Fields> {
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(WAIT_MS) })
  } catch {
    throw new GoogleError(0, 'no answer')
  }
  const body: unknown = response.status === 204 ? {} : await response.json().catch(() => ({}))
  if (!response.ok) throw new GoogleError(response.status, reasonIn(body))
  return isFields(body) ? body : {}
}

export interface Client {
  id: string
  secret: string
}
const post = (fields: Record<string, string>): RequestInit => ({ method: 'POST', body: new URLSearchParams(fields) })

/** Where to send someone to connect. `consent` makes Google give a lasting sign-in every time. */
export const consentUrl = (clientId: string, redirect: string, state: string) =>
  `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'select_account consent',
    state,
  })}`

/** Swaps the one-time code for a lasting sign-in. Returns null if a permission was left unticked. */
export async function tokenFromCode(client: Client, code: string, redirect: string): Promise<string | null> {
  const answer = await ask(
    TOKEN,
    post({
      client_id: client.id,
      client_secret: client.secret,
      code,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
    }),
  )
  const given = typeof answer.scope === 'string' ? answer.scope.split(' ') : []
  return typeof answer.refresh_token === 'string' && SCOPES.every((scope) => given.includes(scope))
    ? answer.refresh_token
    : null
}

export const revoke = (token: string) => ask('https://oauth2.googleapis.com/revoke', post({ token }))

export interface CalendarChoice {
  id: string
  name: string
  /** Shared with permission to make changes. */
  writable: boolean
}

export interface GoogleCalendar {
  calendars: () => Promise<CalendarChoice[]>
  events: (calendar: string, from: string, to: string) => Promise<GoogleEvent[]>
  /** Null if it isn't there any more. */
  event: (calendar: string, id: string) => Promise<GoogleEvent | null>
  insert: (calendar: string, event: Fields, tell: boolean) => Promise<void>
  patch: (calendar: string, id: string, changes: Fields, tell: boolean) => Promise<void>
  remove: (calendar: string, id: string, tell: boolean) => Promise<void>
}

const isGone = (error: unknown) => error instanceof GoogleError && (error.status === 404 || error.status === 410)

export async function connectTo(client: Client, refreshToken: string): Promise<GoogleCalendar> {
  const signedIn = await ask(
    TOKEN,
    post({
      client_id: client.id,
      client_secret: client.secret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  )
  const headers = { Authorization: `Bearer ${String(signedIn.access_token)}`, 'Content-Type': 'application/json' }
  const call = (path: string, method = 'GET', body?: Fields) =>
    ask(`${API}${path}`, { method, headers, ...(body && { body: JSON.stringify(body) }) })
  const eventsPath = (calendar: string, id = '') =>
    `/calendars/${encodeURIComponent(calendar)}/events${id && `/${encodeURIComponent(id)}`}`
  /** `all` lets the other person's Google tell them about an invitation. */
  const updates = (tell: boolean) => `?sendUpdates=${tell ? 'all' : 'none'}`

  async function pages(path: string, query: URLSearchParams): Promise<Fields[]> {
    const items: Fields[] = []
    for (;;) {
      const page = await call(`${path}?${query}`)
      if (Array.isArray(page.items)) items.push(...page.items.filter(isFields))
      if (typeof page.nextPageToken !== 'string') return items
      query.set('pageToken', page.nextPageToken)
    }
  }

  return {
    calendars: async () =>
      (await pages('/users/me/calendarList', new URLSearchParams({ maxResults: '250' }))).flatMap((item) =>
        /* Only people's main calendars, whose id is their address: that is what an invitation needs. */
        typeof item.id === 'string' && !item.primary && !item.id.endsWith('calendar.google.com')
          ? {
              id: item.id,
              name: String(item.summaryOverride ?? item.summary ?? item.id),
              writable: item.accessRole === 'writer' || item.accessRole === 'owner',
            }
          : [],
      ),
    events: async (calendar, from, to) => {
      const query = new URLSearchParams({ singleEvents: 'true', maxResults: '2500', timeMin: from, timeMax: to })
      /* Leaves out birthdays, focus time and working locations. */
      for (const type of ['default', 'fromGmail', 'outOfOffice']) query.append('eventTypes', type)
      const items = await pages(eventsPath(calendar), query)
      return items.filter((item): item is Fields & GoogleEvent => typeof item.id === 'string')
    },
    event: async (calendar, id) => {
      try {
        const event = await call(eventsPath(calendar, id))
        return typeof event.id === 'string' && event.status !== 'cancelled' ? (event as Fields & GoogleEvent) : null
      } catch (error) {
        if (isGone(error)) return null
        throw error
      }
    },
    insert: async (calendar, event, tell) => void (await call(eventsPath(calendar) + updates(tell), 'POST', event)),
    patch: async (calendar, id, changes, tell) =>
      void (await call(eventsPath(calendar, id) + updates(tell), 'PATCH', changes)),
    remove: async (calendar, id, tell) => {
      try {
        await call(eventsPath(calendar, id) + updates(tell), 'DELETE')
      } catch (error) {
        if (!isGone(error)) throw error
      }
    },
  }
}
