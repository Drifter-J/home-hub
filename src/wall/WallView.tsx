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
            <CalendarBlock now={now} plans={plans} hourHeight={showGoat ? 54 : 62} />
          </ErrorBoundary>
        </section>
        <ErrorBoundary fallback={<Broken what="To-dos" />}>
          <TodosBlock now={now} todos={todos} />
        </ErrorBoundary>
      </div>
      <ErrorBoundary fallback={<Broken what="The weather" />}>
        <WeatherBlock now={now} weather={weather} />
      </ErrorBoundary>
      <ErrorBoundary fallback={<Broken what="Trains" />}>
        <TrainsBlock now={now} board={trains} />
      </ErrorBoundary>
    </div>
  )
}
