import type { BrowserContext, Route } from '@playwright/test'

/**
 * Weather and trains for the flows, answered here instead of by the internet, so a flow sees the same
 * thing every time and passes with no connection. The replies have the shapes that
 * `src/shared/live/weather.ts` and `src/shared/live/trains.ts` read.
 *
 * `suspended` has no trains on either line because of a fault, and `closed` none because it is night.
 */
export type Live = 'working' | 'down' | 'suspended' | 'closed'

const HOURS = 72

/** `2027-01-14` for a moment in time, as the home's clock would show it. */
const londonDay = (at: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' }).format(at)

/**
 * An hourly forecast in Open-Meteo's shape, from the start of `now`'s day: mild, dry and overcast.
 * Three days, so a flow that runs across midnight still finds its hour.
 */
export function weatherReply(now = new Date()) {
  const start = new Date(`${londonDay(now)}T00:00:00Z`).getTime()
  const hours = Array.from({ length: HOURS }, (_, i) => new Date(start + i * 3_600_000))
  return {
    hourly: {
      time: hours.map((hour) => hour.toISOString().slice(0, 16)),
      temperature_2m: hours.map(() => 8),
      apparent_temperature: hours.map(() => 6),
      precipitation_probability: hours.map(() => 10),
      weather_code: hours.map(() => 3),
      is_day: hours.map((hour) => (hour.getUTCHours() >= 8 && hour.getUTCHours() < 16 ? 1 : 0)),
    },
  }
}

const arrival = (direction: string, timeToStation: number, destinationName: string) => ({
  direction,
  timeToStation,
  destinationName,
})

/** TfL's arrivals for each line. Each has one train going the other way, which the app must leave out. */
export const ARRIVALS = {
  central: [
    arrival('outbound', 540, 'Epping Underground Station'),
    arrival('outbound', 150, 'Hainault Underground Station'),
    arrival('inbound', 60, 'West Ruislip Underground Station'),
    arrival('outbound', 900, 'Epping Underground Station'),
  ],
  mildmay: [
    arrival('inbound', 240, 'Stratford (London) Rail Station'),
    arrival('outbound', 120, 'Richmond Rail Station'),
    arrival('inbound', 1140, 'Stratford (London) Rail Station'),
  ],
}

/** TfL's line statuses: one line running well, one with minor delays. */
export const STATUS = [
  { id: 'central', lineStatuses: [{ statusSeverity: 10, statusSeverityDescription: 'Good Service' }] },
  {
    id: 'mildmay',
    lineStatuses: [
      {
        statusSeverity: 9,
        statusSeverityDescription: 'Minor Delays',
        reason: 'Mildmay Line: Minor delays due to an earlier signal failure.',
      },
    ],
  },
]

/** TfL gives a reason for most faults, but not all. */
const SUSPENDED = [
  {
    id: 'central',
    lineStatuses: [
      {
        statusSeverity: 2,
        statusSeverityDescription: 'Suspended',
        reason: 'Central Line: No service while we fix a signal failure.',
      },
    ],
  },
  { id: 'mildmay', lineStatuses: [{ statusSeverity: 2, statusSeverityDescription: 'Suspended' }] },
]
const CLOSED = ['central', 'mildmay'].map((id) => ({
  id,
  lineStatuses: [{ statusSeverity: 20, statusSeverityDescription: 'Service Closed' }],
}))
const STATUSES = { working: STATUS, suspended: SUSPENDED, closed: CLOSED }

/** The app asks from another address, so the browser wants to be told that is allowed. */
const json = (route: Route, body: unknown) =>
  route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } })
const down = (route: Route) => route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' } })

/**
 * Answers every weather and train request made in `context`. Call it again to change the answers,
 * for example to take the services down part-way through a flow. `now` is the browser's time, when a
 * flow has set its clock.
 */
export async function serveLive(context: BrowserContext, live: Live, now?: Date) {
  await context.unrouteAll({ behavior: 'wait' })
  /* Nothing else may reach the internet. Routes added later are tried first, so this one catches the rest. */
  await context.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => route.abort(),
  )
  await context.route('**/v1/forecast?*', (route) => (live === 'down' ? down(route) : json(route, weatherReply(now))))
  await context.route('**/Line/*/Status', (route) => (live === 'down' ? down(route) : json(route, STATUSES[live])))
  await context.route('**/Line/*/Arrivals/*', (route) => {
    const line = new URL(route.request().url()).pathname.split('/')[2]
    const trains = line === 'central' || line === 'mildmay' ? ARRIVALS[line] : null
    return live === 'down' || !trains ? down(route) : json(route, live === 'working' ? trains : [])
  })
}
