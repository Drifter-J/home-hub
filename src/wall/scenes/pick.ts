import { clockFromMinutes, isoDate, minuteOfDay } from '@/shared/dates'
import type { Live } from '@/shared/live/useLive'
import { sky, WEATHER_STALE_MS, type Hour } from '@/shared/live/weather'
import type { SceneName } from './shows'

/** The Year of the Goat. The scenes play for the whole of it, and not before or after. */
const SCENES_YEAR = 2027
export const scenesAreOn = (now: Date) => now.getFullYear() === SCENES_YEAR

/** What it is like out of the window, as far as the scenes care. */
export interface Outside {
  raining: boolean
  night: boolean
}

/** From this hour of the forecast. With no forecast, or one too old to trust, it is taken to be a dry day. */
export function outside(weather: Live<Hour[]>, now: Date): Outside {
  const thisHour = `${isoDate(now)}T${clockFromMinutes(minuteOfDay(now)).slice(0, 2)}:00`
  const fresh = weather.value && now.getTime() - weather.at < WEATHER_STALE_MS ? weather.value : []
  const hour = fresh.find((h) => h.time === thisHour)
  if (!hour) return { raining: false, night: false }
  const name = sky(hour)
  return { raining: name === 'rain' || name === 'storm', night: !hour.isDay }
}

/** These play at any time. The other two wait for the weather and the hour. */
const ANY_TIME: SceneName[] = ['cooking', 'running', 'walk', 'train', 'dancing', 'five']

/**
 * The scene to play after `last`. While it rains, or after dark, every other scene is the one that fits,
 * with one of the rest in between. Otherwise any of the rest, but never the same one twice running.
 */
export function nextScene(last: SceneName | null, { raining, night }: Outside, random = Math.random): SceneName {
  const fitting: SceneName[] = [...(raining ? (['rain'] as const) : []), ...(night ? (['night'] as const) : [])]
  const fittingIsDue = fitting.length > 0 && last !== 'rain' && last !== 'night'
  const choices = fittingIsDue ? fitting : ANY_TIME.filter((name) => name !== last)
  const chosen = Math.floor(random() * choices.length)
  return choices.reduce((kept, name, i) => (i === chosen ? name : kept))
}
