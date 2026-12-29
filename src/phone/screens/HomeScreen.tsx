import { cn } from '@/lib/utils'
import { dueTodayOrLate } from '@/shared/data/todos'
import { googleNotice } from '@/shared/data/google'
import { useGoogle, useHub } from '@/shared/data/store'
import { clockFromMinutes, format, isoDate, minuteOfDay } from '@/shared/dates'
import { useTrains, useWeather } from '@/shared/live/hooks'
import { STATIONS, TRAINS_STALE_MS } from '@/shared/live/trains'
import { advise, icon, pickSlots } from '@/shared/live/weather'
import { useNow } from '@/shared/useNow'
import { ScreenTitle } from '../parts'
import { ownerBg, ownerTentative } from '../styles'
import { TodoRow } from './TodosScreen'

const MAX_PLANS = 3
const WEATHER_STALE_MS = 3 * 60 * 60_000
/** Train colours. Used for trains and nothing else. */
const badge = {
  good: 'border-input',
  ended: 'border-input text-muted-foreground',
  minor: 'border-delay bg-delay text-primary-foreground',
  severe: 'border-stop bg-stop text-primary-foreground',
}

/** The same four blocks as the wall, stacked. */
export function HomeScreen() {
  const now = useNow()
  const plans = useHub((d) => d.plans)
  const todos = useHub((d) => d.todos)
  const weather = useWeather()
  const trains = useTrains()
  const notice = googleNotice(useGoogle(), now.getTime())

  const today = isoDate(now)
  const minute = minuteOfDay(now)
  const left = plans
    .filter((p) => p.date === today && (p.end === undefined || p.end > minute))
    .sort((a, b) => (a.start ?? -1) - (b.start ?? -1))
  const due = dueTodayOrLate(todos, today).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
  const nowTime = `${today}T${clockFromMinutes(minute)}`
  const forecast = weather.value && now.getTime() - weather.at < WEATHER_STALE_MS ? weather.value : null
  const advice = forecast && advise(forecast, nowTime)
  const board = trains.value && now.getTime() - trains.at < TRAINS_STALE_MS ? trains.value : null

  return (
    <>
      <ScreenTitle>{format(now, { weekday: 'long', day: 'numeric' })}</ScreenTitle>

      {notice && (
        <a href="#/more" className="mb-3 block rounded-xl border border-input p-3 active:opacity-70">
          {notice} <span className="underline">Open Settings</span>
        </a>
      )}

      <a
        href="#/calendar"
        className="block border-b border-border pb-3 active:opacity-70"
        aria-label="Today’s plans, open the calendar"
      >
        {left.length === 0 && <p className="text-muted-foreground">No more plans today</p>}
        {left.slice(0, MAX_PLANS).map((plan) => (
          <p key={plan.id} className="flex min-h-10 items-center gap-2.5">
            <span
              className={cn(
                'h-7 w-1.5 rounded-full',
                plan.tentative ? ownerTentative[plan.owner] : ownerBg[plan.owner],
              )}
            />
            <span className="flex-1 truncate font-semibold">{plan.title}</span>
            <span className="text-muted-foreground">
              {plan.tentative && 'Tentative, '}
              {plan.start === undefined ? 'All day' : plan.start <= minute ? 'Now' : clockFromMinutes(plan.start)}
            </span>
          </p>
        ))}
        {left.length > MAX_PLANS && (
          <p className="text-sm text-muted-foreground">+{left.length - MAX_PLANS} more today</p>
        )}
      </a>

      <section aria-label="Due today" className="pb-1">
        {due.length === 0 ? (
          <p className="border-b border-border py-3 text-muted-foreground">Nothing due today</p>
        ) : (
          <ul>
            {due.map((todo) => (
              <TodoRow key={todo.id} todo={todo} today={today} showList />
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Weather" className="border-b border-border py-3">
        {forecast && advice ? (
          <>
            <p className="flex gap-3">
              {pickSlots(forecast, nowTime).map((slot) => (
                <span key={slot.time}>
                  {icon(slot)} {Math.round(slot.degrees)}°
                </span>
              ))}
            </p>
            <p className="font-semibold">{advice.headline}</p>
            <p className="text-sm text-muted-foreground">{advice.detail}</p>
          </>
        ) : (
          <p className="text-muted-foreground">
            {forecast || weather.failed ? 'Weather unavailable' : 'Loading the weather…'}
          </p>
        )}
      </section>

      <section aria-label="Trains" className="py-2">
        {!board && (
          <p className="py-1 text-muted-foreground">
            {trains.failed ? 'Live train times paused' : 'Loading train times…'}
          </p>
        )}
        {board &&
          STATIONS.map((station) => {
            const status = board.status[station.id]
            const next = board.trains[station.id]
            return (
              <div key={station.id} className="flex min-h-12 items-center justify-between gap-2">
                <p>
                  {station.name}
                  <span className="block text-sm text-muted-foreground">
                    {next.length
                      ? `${next.map((t) => t.minutes).join(', ')} min`
                      : status?.level === 'severe'
                        ? status.reason || 'No trains'
                        : 'No trains listed'}
                  </span>
                </p>
                {status && (
                  <span
                    className={cn(
                      'shrink-0 rounded-full border-[1.5px] px-2 text-xs leading-5 font-semibold',
                      badge[status.level],
                    )}
                  >
                    {status.text}
                  </span>
                )}
              </div>
            )
          })}
      </section>
    </>
  )
}
