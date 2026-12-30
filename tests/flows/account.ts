import type { BrowserContext, Route } from '@playwright/test'
import { isoToday } from './flow.ts'

/**
 * A pretend online account, for flows about things that only exist with one, such as Google Calendar.
 * Use it with `test.use({ baseURL: SHARED_URL })`: that build asks this pretend server instead of keeping
 * its data in the browser. Nothing here reaches Supabase or Google.
 */
export const SHARED_URL = `http://127.0.0.1:${process.env.COVERAGE === '1' ? 4191 : 4181}`
/** The same address the second build is given in `playwright.config.ts`. */
const SERVER = 'https://hub.example.test'

const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
const json = (route: Route, body: unknown) => route.fulfill({ json: body, headers })

const plan = (letter: string, title: string, rest: object) => ({
  id: letter.repeat(24),
  title,
  date: isoToday(),
  owner: 'both',
  start_min: null,
  end_min: null,
  tentative: false,
  google: 'open',
  ...rest,
})

/** Puts a signed-in account on the device, as if it had signed in before. `sub` is `{"sub":"<id>"}` in base64. */
async function account(context: BrowserContext, id: 'jaye' | 'wall', sub: string) {
  const user = {
    id,
    aud: 'authenticated',
    email: `${id}@example.com`,
    app_metadata: {},
    user_metadata: {},
    created_at: '2027-01-01T00:00:00Z',
  }
  await context.addInitScript(
    ([signedIn, middle]) => {
      const expires_at = Math.floor(Date.now() / 1000) + 86_400
      /* An access token's middle part must be readable. */
      const session = { access_token: `a.${middle}.c`, refresh_token: 'r', token_type: 'bearer', expires_at }
      localStorage.setItem('sb-hub-auth-token', JSON.stringify({ ...session, expires_in: 86_400, user: signedIn }))
    },
    [user, sub] as const,
  )
  /* Live updates: joined, and silent. */
  await context.routeWebSocket(/hub\.example\.test/, () => {})
  return user
}

/** What the `quote` server function answers: a quote and its author, or nothing when it has none to give. */
export interface QuoteReply {
  quote: string
  author: string
}

/**
 * Signs the wall in, with an empty home, and answers its request for the quote of the day with `quote`.
 * Call it after `serveLive`, which clears every earlier answer.
 */
export async function signInWall(context: BrowserContext, quote: QuoteReply | null) {
  const user = await account(context, 'wall', 'eyJzdWIiOiJ3YWxsIn0')

  await context.route(`${SERVER}/**`, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers })
    const path = new URL(request.url()).pathname
    if (path.endsWith('/members')) return json(route, { role: 'wall' })
    if (path.endsWith('/settings')) return json(route, null)
    if (path.startsWith('/auth/')) return json(route, user)
    if (path.endsWith('/functions/v1/quote'))
      return quote ? json(route, quote) : route.fulfill({ status: 502, json: { error: 'unavailable' }, headers })
    return json(route, [])
  })
}

/** Signs Jaye in and answers everything the app asks. Google starts off not connected. */
export async function signInJaye(context: BrowserContext) {
  const user = await account(context, 'jaye', 'eyJzdWIiOiJqYXllIn0')
  const status = {
    id: true,
    connected: false,
    ready: false,
    synced_at: null as string | null,
    problem: null as string | null,
  }
  let tentative = true

  await context.route(`${SERVER}/**`, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers })
    const path = new URL(request.url()).pathname
    if (path.endsWith('/members')) return json(route, { role: 'jaye' })
    if (path.endsWith('/google_status')) return json(route, status)
    if (path.endsWith('/plans'))
      return json(
        route,
        status.ready
          ? [
              plan('a', 'Dentist', { owner: 'meldee', start_min: 600, end_min: 660 }),
              plan('b', 'Ramen night', { start_min: 720, end_min: 840, tentative }),
            ]
          : [],
      )
    if (path.endsWith('/settings')) return json(route, null)
    if (path.startsWith('/auth/')) return json(route, user)
    if (path.endsWith('/functions/v1/google')) {
      const { action } = request.postDataJSON() as { action: string }
      if (action === 'connect') return json(route, { url: 'https://accounts.google.com/pretend' })
      if (action === 'calendars')
        return json(route, {
          calendars: [
            { id: 'meldee@example.com', name: 'Meldee', writable: true },
            { id: 'jaye@example.com', name: 'Jaye', writable: true },
          ],
          chosen: {},
        })
      if (action === 'choose') Object.assign(status, { ready: true, synced_at: new Date().toISOString() })
      return json(route, { busy: false, problem: null })
    }
    return json(route, [])
  })

  /* Stands in for Google's own page, and plainly says so. */
  await context.route('https://accounts.google.com/pretend', (route) => {
    status.connected = true
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark">
        <body style="font: 1.1rem/1.5 system-ui; padding: 20vh 1.5rem">
        <h1>Google’s page opens here</h1>
        <p>This is a stand-in for the video. On the real page, pick the hub’s Google account and tick both permissions.</p>
        <p><a href="${SHARED_URL}/google-connected.html">Continue</a></p>`,
    })
  })

  return {
    /** Meldee accepts the invitation in Google Calendar, and the server has synced it. */
    accept: () => {
      tentative = false
    },
  }
}
