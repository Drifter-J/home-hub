/** Weather from Open-Meteo, which is free and needs no account. Advice comes from simple rules, not AI. */

/** A point by East Acton station, to two decimal places. */
const PLACE = { latitude: 51.52, longitude: -0.25 }
const API = import.meta.env.VITE_WEATHER_API || 'https://api.open-meteo.com'
export const WEATHER_URL =
  `${API}/v1/forecast?latitude=${PLACE.latitude}&longitude=${PLACE.longitude}` +
  '&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,is_day&timezone=Europe%2FLondon&forecast_days=2'

/** How often the forecast is fetched. It changes slowly, so this is plenty. */
export const WEATHER_EVERY_MS = 20 * 60_000

/**
 * A forecast older than this is too old to dress by: about three hours, or nine missed fetches in a
 * row. Until then, an hourly forecast is still close enough to pick a coat or an umbrella, and a short
 * outage doesn't blank the block.
 */
export const WEATHER_STALE_MS = 9 * WEATHER_EVERY_MS

export interface Hour {
  /** Local time as `2027-01-14T13:00`. */
  time: string
  degrees: number
  feelsLike: number
  rainChance: number
  code: number
  isDay: boolean
}

const isNumber = (value: unknown): value is number => typeof value === 'number'

/** What an hour is made of, in Open-Meteo's words. */
const PARTS = ['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'weather_code', 'is_day'] as const

/** Open-Meteo sends one list for each part, all as long as the list of times. One gap spoils the whole answer. */
export function parseWeather(json: unknown): Hour[] | null {
  if (typeof json !== 'object' || json === null || !('hourly' in json)) return null
  const hourly = json.hourly
  if (typeof hourly !== 'object' || hourly === null) return null
  const { time: times, ...rest } = hourly as Record<string, unknown>
  if (!Array.isArray(times)) return null
  const lists = PARTS.map((part) => rest[part])
  if (!lists.every((list): list is unknown[] => Array.isArray(list) && list.length === times.length)) return null
  const hours: Hour[] = []
  for (const [i, time] of times.entries()) {
    const [degrees, feelsLike, rainChance, code, day] = lists.map((list) => list[i])
    if (typeof time !== 'string' || !isNumber(degrees) || !isNumber(feelsLike) || !isNumber(rainChance)) return null
    if (!isNumber(code) || !isNumber(day)) return null
    hours.push({ time, degrees, feelsLike, rainChance, code, isDay: day === 1 })
  }
  return hours
}

/** Weather codes are the international WMO ones. */
export function icon({ code, isDay }: Pick<Hour, 'code' | 'isDay'>): string {
  if (code >= 95) return '⛈️'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '🌨️'
  if (code >= 51) return '🌧️'
  if (code === 45 || code === 48) return '🌫️'
  if (code === 3) return '☁️'
  if (!isDay) return '🌙'
  return code === 0 ? '☀️' : '🌤️'
}

const hourOf = (time: string) => Number(time.slice(11, 13))
const label = (hour: number) => `${String(hour).padStart(2, '0')}:00`

export interface Slot extends Hour {
  label: string
}

const ANCHORS = [8, 13, 17, 21]

/** Now, then the next three of 08:00, 13:00, 17:00 and 21:00. `nowTime` is local, as `2027-01-14T10:20`. */
export function pickSlots(hours: Hour[], nowTime: string): Slot[] {
  const thisHour = `${nowTime.slice(0, 13)}:00`
  const start = hours.findIndex((h) => h.time === thisHour)
  const first = hours[start]
  if (!first) return []
  const later = hours.slice(start + 1).filter((h) => ANCHORS.includes(hourOf(h.time)))
  return [{ ...first, label: 'Now' }, ...later.slice(0, 3).map((h) => ({ ...h, label: label(hourOf(h.time)) }))]
}

export interface Advice {
  headline: string
  detail: string
}

const COAT_BELOW = 10
const HOODIE_BELOW = 20
const UMBRELLA_FROM = 40
const HOURS_AHEAD = 12

/** `warmth` shifts the limits for someone who feels the cold more (positive) or less (negative). */
export function advise(hours: Hour[], nowTime: string, warmth = 0): Advice | null {
  const thisHour = `${nowTime.slice(0, 13)}:00`
  const start = hours.findIndex((h) => h.time === thisHour)
  const ahead = start < 0 ? [] : hours.slice(start, start + HOURS_AHEAD)
  const now = ahead[0]
  if (!now) return null
  const coldest = Math.min(...ahead.map((h) => h.feelsLike))
  const wet = ahead.filter((h) => h.rainChance >= UMBRELLA_FROM)
  const wear = coldest < COAT_BELOW + warmth ? '🧥 Coat' : coldest < HOODIE_BELOW + warmth ? '🧶 Hoodie' : '👕 T-shirt'
  const lastWet = wet.at(-1)
  const firstWet = wet[0]
  const rain =
    !firstWet || !lastWet
      ? 'Dry'
      : firstWet === now
        ? `Rain until ${label((hourOf(lastWet.time) + 1) % 24)}`
        : `Rain from ${label(hourOf(firstWet.time))}`
  return {
    headline: firstWet ? `${wear} + ☂️ umbrella` : wear,
    detail: `${rain}, feels like ${Math.round(now.feelsLike)}° now`,
  }
}
