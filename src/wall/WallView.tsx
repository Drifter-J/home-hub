import { useMemo } from 'react'
import { useHub } from '@/shared/data/store'
import { format, minuteOfDay } from '@/shared/dates'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { useTrains, useWeather } from '@/shared/live/hooks'
import { CalendarBlock } from './blocks/CalendarBlock'
import { QuoteBlock } from './blocks/QuoteBlock'
import { TodosBlock } from './blocks/TodosBlock'
import { TrainsBlock } from './blocks/TrainsBlock'
import { WeatherBlock } from './blocks/WeatherBlock'
import { clock } from '@/shared/lanes'
import { WalkingGoat } from './WalkingGoat'
import './wall.css'

/** As wide as the inside of the calendar's card. */
const GOAT_WIDTH = 590

/** Shown in place of a block that broke. The style sheet draws it as a card of its own where it isn't already inside one. */
const Broken = ({ what }: { what: string }) => (
  <p className="broken">
    <b>{what} hit a problem</b>
    <small>It will try again in a minute.</small>
  </p>
)

/** `showGoat` is for the wall test only, until themes are built. */
export function WallView({ now, showGoat }: { now: Date; showGoat: boolean }) {
  const plans = useHub((d) => d.plans)
  const todos = useHub((d) => d.todos)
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
          {showGoat && <WalkingGoat width={GOAT_WIDTH} height={116} dot={5.2} />}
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
