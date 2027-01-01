import { useMemo } from 'react'
import { useHub } from '@/shared/data/store'
import { useTodos } from '@/shared/data/useTodos'
import { format, minuteOfDay } from '@/shared/dates'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { useTrains, useWeather } from '@/shared/live/hooks'
import { CalendarBlock } from './blocks/CalendarBlock'
import { QuoteBlock } from './blocks/QuoteBlock'
import { TodosBlock } from './blocks/TodosBlock'
import { TrainsBlock } from './blocks/TrainsBlock'
import { WeatherBlock } from './blocks/WeatherBlock'
import { clock } from '@/shared/lanes'
import { DottedScenes } from './scenes/DottedScenes'
import { outside, scenesAreOn } from './scenes/pick'
import './wall.css'

/** Shown in place of a block that broke. The style sheet draws it as a card of its own where it isn't already inside one. */
const Broken = ({ what }: { what: string }) => (
  <p className="broken">
    <b>{what} hit a problem</b>
    <small>It will try again in a minute.</small>
  </p>
)

export function WallView({ now }: { now: Date }) {
  const plans = useHub((d) => d.plans)
  const todos = useTodos()
  const weather = useWeather()
  const trains = useTrains()
  /*
   * `now` ticks every second, but nothing in these blocks changes faster than once a minute. They are
   * given a time that only changes with the minute, and are wrapped in `memo`, so the plans, to-dos
   * and forecast aren't sorted and laid out again 60 times a minute for weeks on end.
   */
  const minute = Math.floor(now.getTime() / 60_000)
  const thisMinute = useMemo(() => new Date(minute * 60_000), [minute])

  return (
    <div className="wall">
      <header>
        <b>{format(now, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
        <time>{clock(minuteOfDay(now) / 60)}</time>
      </header>
      <div className="wall-top">
        <section className="card calendar" aria-label="Calendar">
          {scenesAreOn(thisMinute) ? <DottedScenes {...outside(weather, thisMinute)} /> : null}
          <ErrorBoundary fallback={<Broken what="The calendar" />}>
            <CalendarBlock now={thisMinute} plans={plans} />
          </ErrorBoundary>
        </section>
        <ErrorBoundary fallback={<Broken what="To-dos" />}>
          <TodosBlock now={thisMinute} todos={todos} />
        </ErrorBoundary>
      </div>
      <ErrorBoundary fallback={<Broken what="The weather" />}>
        <WeatherBlock now={thisMinute} weather={weather} />
      </ErrorBoundary>
      <ErrorBoundary fallback={<Broken what="Trains" />}>
        {/* Trains keep the exact time: theirs go out of date in two minutes, and the block is cheap. */}
        <TrainsBlock now={now} board={trains} />
      </ErrorBoundary>
      <ErrorBoundary fallback={<Broken what="The quote" />}>
        <QuoteBlock now={thisMinute} />
      </ErrorBoundary>
    </div>
  )
}
