import { useMemo } from 'react'
import { useHub } from '@/shared/data/store'
import { format, minuteOfDay } from '@/shared/dates'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { useTrains, useWeather } from '@/shared/live/hooks'
import { CalendarBlock } from './blocks/CalendarBlock'
import { TodosBlock } from './blocks/TodosBlock'
import { TrainsBlock } from './blocks/TrainsBlock'
import { WeatherBlock } from './blocks/WeatherBlock'
import { clock } from '@/shared/lanes'
import { WalkingGoat } from './WalkingGoat'
import './wall.css'

const Broken = ({ what }: { what: string }) => (
  <div className="broken">
    {what} hit a problem
    <small>It will try again in a minute.</small>
  </div>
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
      <div className="wall-top">
        <section className="calendar" aria-label="Calendar">
          <header>
            <b>{now.getDate()}</b>
            <div>
              <time>{clock(minuteOfDay(now) / 60)}</time>
              {format(now, { weekday: 'long' })}, {format(now, { month: 'long', year: 'numeric' })}
            </div>
          </header>
          {showGoat && <WalkingGoat width={640} height={116} dot={5.2} />}
          <ErrorBoundary fallback={<Broken what="The calendar" />}>
            <CalendarBlock now={thisMinute} plans={plans} hourHeight={showGoat ? 54 : 62} />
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
    </div>
  )
}
