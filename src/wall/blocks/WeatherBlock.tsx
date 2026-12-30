import { memo } from 'react'
import { clockFromMinutes, isoDate, minuteOfDay } from '@/shared/dates'
import type { Live } from '@/shared/live/useLive'
import {
  advise,
  pickSlots,
  sky,
  thingName,
  WEATHER_STALE_MS,
  type Hour,
  type Sky,
  type Thing,
} from '@/shared/live/weather'

/** The wall draws the sky and the clothes as emoji. The phone draws its own icons. */
const SKY: Record<Sky, string> = {
  storm: '⛈️',
  snow: '🌨️',
  rain: '🌧️',
  fog: '🌫️',
  cloud: '☁️',
  night: '🌙',
  sun: '☀️',
  sunAndCloud: '🌤️',
}
const THING: Record<Thing, string> = { coat: '🧥', hoodie: '🧶', tshirt: '👕', umbrella: '☂️' }

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const WeatherBlock = memo(function WeatherBlock({ now, weather }: { now: Date; weather: Live<Hour[]> }) {
  const nowTime = `${isoDate(now)}T${clockFromMinutes(minuteOfDay(now))}`
  const fresh = weather.value && now.getTime() - weather.at < WEATHER_STALE_MS ? weather.value : null
  const slots = fresh ? pickSlots(fresh, nowTime) : []
  const advice = fresh ? advise(fresh, nowTime) : null

  if (!advice || slots.length === 0)
    return (
      <section className="weather paused" aria-label="Weather">
        <p>
          Weather unavailable
          <small>It comes back by itself when the connection does.</small>
        </p>
      </section>
    )

  return (
    <section className="weather" aria-label="Weather">
      {slots.map((slot) => (
        <div key={slot.time}>
          {slot.label}
          <b>
            {SKY[sky(slot)]} {Math.round(slot.degrees)}°
          </b>
        </div>
      ))}
      <p>
        {advice.take.map((thing) => `${THING[thing]} ${thingName[thing]}`).join(' + ')}
        <small>{advice.detail}</small>
      </p>
    </section>
  )
})
