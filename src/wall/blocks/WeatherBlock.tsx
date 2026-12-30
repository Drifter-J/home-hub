import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { memo } from 'react'
import { clockFromMinutes, isoDate, minuteOfDay } from '@/shared/dates'
import type { Live } from '@/shared/live/useLive'
import { advise, pickSlots, sky, WEATHER_STALE_MS, type Hour, type Sky } from '@/shared/live/weather'

/** The sky as a line drawing. What to wear is written in words, so it has no pictures here. */
const SKY: Record<Sky, LucideIcon> = {
  storm: CloudLightning,
  snow: CloudSnow,
  rain: CloudRain,
  fog: CloudFog,
  cloud: Cloud,
  night: Moon,
  sun: Sun,
  sunAndCloud: CloudSun,
}

function SkyIcon({ name }: { name: Sky }) {
  const Icon = SKY[name]
  return <Icon aria-hidden size={48} strokeWidth={1.6} />
}

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const WeatherBlock = memo(function WeatherBlock({ now, weather }: { now: Date; weather: Live<Hour[]> }) {
  const nowTime = `${isoDate(now)}T${clockFromMinutes(minuteOfDay(now))}`
  const fresh = weather.value && now.getTime() - weather.at < WEATHER_STALE_MS ? weather.value : null
  const slots = fresh ? pickSlots(fresh, nowTime) : []
  const advice = fresh ? advise(fresh, nowTime) : null
  const [current] = slots

  if (!advice || !current)
    return (
      <section className="card paused" aria-label="Weather">
        <p>
          <b>Weather unavailable</b>
          <small>It comes back by itself when the connection does.</small>
        </p>
      </section>
    )

  return (
    <section className="card weather" aria-label="Weather">
      <b>{Math.round(current.degrees)}°</b>
      <p>
        <b>{advice.headline}</b>
        <small>{advice.detail}</small>
      </p>
      <ol>
        {slots.map((slot) => (
          <li key={slot.time}>
            <small>{slot.label}</small>
            <SkyIcon name={sky(slot)} />
            <b>{Math.round(slot.degrees)}°</b>
          </li>
        ))}
      </ol>
    </section>
  )
})
