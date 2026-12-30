import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudOff,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  TrainFront,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { dueTodayOrLate } from '@/shared/data/todos'
import { googleNotice } from '@/shared/data/google'
import { useGoogle, useHub } from '@/shared/data/store'
import { clockFromMinutes, format, isoDate, minuteOfDay } from '@/shared/dates'
import { useTrains, useWeather } from '@/shared/live/hooks'
import { STATIONS, TRAINS_STALE_MS, type Level } from '@/shared/live/trains'
import { advise, pickSlots, sky, WEATHER_STALE_MS, type Sky } from '@/shared/live/weather'
import { ownerName, type Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import { Badge, Card, CardTitle, ScreenTitle, Skeleton } from '../parts'
import { cardClass, ownerBg, ownerTentative } from '../styles'
import { homeSummary } from '../summary'
import { TodoRow } from './TodosScreen'

const MAX_PLANS = 3
/** Train colours. Used for trains and nothing else. */
const statusTone = { good: 'plain', ended: 'quiet', minor: 'delay', severe: 'stop' } as const satisfies Record<
  Level,
  string
>
const skyIcon: Record<Sky, LucideIcon> = {
  storm: CloudLightning,
  snow: CloudSnow,
  rain: CloudRain,
  fog: CloudFog,
  cloud: Cloud,
  night: Moon,
  sun: Sun,
  sunAndCloud: CloudSun,
}
/** Drawn at 32px, so a thinner line than the tab bar's keeps the same weight on screen. */
const bigIcon = { 'aria-hidden': true, strokeWidth: 1.5, className: 'size-8 shrink-0' } as const
/** A card that is one link: it dims when pressed and shows a ring for the keyboard. */
const cardLink = cn(cardClass, 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-70')

/** What a weather or trains card shows while it has nothing: a faint picture, then why. */
function Missing({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return (
    <>
      <Icon {...bigIcon} className={cn(bigIcon.className, 'text-disabled')} />
      <p className="text-summary text-muted-foreground">{children}</p>
    </>
  )
}

/** The same four blocks as the wall, as cards. */
export function HomeScreen({ me }: { me: Person }) {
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
  const due = dueTodayOrLate(todos, today)
  const nowTime = `${today}T${clockFromMinutes(minute)}`
  const forecast = weather.value && now.getTime() - weather.at < WEATHER_STALE_MS ? weather.value : null
  const current = forecast ? pickSlots(forecast, nowTime)[0] : undefined
  const advice = forecast ? advise(forecast, nowTime) : null
  const board = trains.value && now.getTime() - trains.at < TRAINS_STALE_MS ? trains.value : null
  const SkyIcon = current ? skyIcon[sky(current)] : Cloud

  return (
    <>
      <ScreenTitle
        summary={homeSummary(format(now, { weekday: 'long' }), left.length, due.length)}
        action={
          <a
            href="#/more"
            aria-label={`Signed in as ${ownerName[me]}, open Settings`}
            className={cn(buttonVariants({ size: 'icon' }))}
          >
            {ownerName[me].charAt(0)}
          </a>
        }
      >
        {format(now, { day: 'numeric', month: 'long' })}
      </ScreenTitle>

      <div className="flex flex-col gap-3.5">
        {notice && (
          <a href="#/more" className={cn(cardLink, 'text-summary')}>
            {notice} <span className="font-semibold text-me">Open Settings</span>
          </a>
        )}

        <a
          href="#/calendar"
          className={cn(cardLink, 'flex flex-col gap-1')}
          aria-label="Today’s plans, open the calendar"
        >
          <CardTitle>Today</CardTitle>
          {left.length === 0 && <p className="pt-1 text-summary text-muted-foreground">No more plans today</p>}
          {left.slice(0, MAX_PLANS).map((plan) => (
            <p key={plan.id} className="flex h-12 items-center gap-3">
              <span
                className={cn(
                  'h-7 w-1 shrink-0 rounded-sm',
                  plan.tentative ? ownerTentative[plan.owner] : ownerBg[plan.owner],
                )}
              />
              <span className="flex-1 truncate font-semibold">{plan.title}</span>
              <span className="flex shrink-0 items-center gap-1 text-label text-muted-foreground tabular-nums">
                {plan.tentative && 'Tentative, '}
                {plan.start === undefined ? (
                  'All day'
                ) : plan.start <= minute ? (
                  <Badge tone="me">Now</Badge>
                ) : (
                  clockFromMinutes(plan.start)
                )}
              </span>
            </p>
          ))}
          {left.length > MAX_PLANS && (
            <p className="text-label text-muted-foreground">+{left.length - MAX_PLANS} more today</p>
          )}
        </a>

        <Card aria-label="Due today" className="flex flex-col gap-1">
          <CardTitle>Due today</CardTitle>
          {due.length === 0 ? (
            <p className="pt-1 text-summary text-muted-foreground">Nothing due today</p>
          ) : (
            /* The rows are the To-dos screen's. Inside a card they lose their dividing lines,
               and move left so the circles line up with the card's title. */
            <ul className="-ml-2.5 [&>li]:border-0">
              {due.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} showList />
              ))}
            </ul>
          )}
        </Card>

        {/* Side by side, so the grid keeps the two the same height whatever each holds. */}
        <div className="grid grid-cols-2 gap-3.5">
          <Card aria-label="Weather" className="flex flex-col justify-between gap-1.5">
            {current && advice ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-figure font-bold">{Math.round(current.degrees)}°</p>
                  <SkyIcon {...bigIcon} className={cn(bigIcon.className, 'text-muted-foreground')} />
                </div>
                <div className="grid gap-1.5">
                  <p className="font-semibold">{advice.headline}</p>
                  <p className="text-label text-muted-foreground">{advice.detail}</p>
                </div>
              </>
            ) : forecast || weather.failed ? (
              <Missing Icon={CloudOff}>Weather unavailable</Missing>
            ) : (
              <>
                <Skeleton className="h-11 w-16" />
                <p className="text-label text-muted-foreground">Loading the weather…</p>
              </>
            )}
          </Card>

          <Card aria-label="Trains" className="flex flex-col justify-between gap-3">
            {board ? (
              STATIONS.map((station) => {
                const status = board.status[station.id]
                const next = board.trains[station.id]
                return (
                  /* The badge goes under the name: a real station and a real status don't fit on one line. */
                  <div
                    key={station.id}
                    role="group"
                    aria-label={station.name}
                    className="grid justify-items-start gap-1"
                  >
                    <p className="font-semibold">{station.name}</p>
                    {status && <Badge tone={statusTone[status.level]}>{status.text}</Badge>}
                    <p className="text-label text-muted-foreground">
                      {next.length
                        ? `${next.map((t) => t.minutes).join(', ')} min`
                        : status?.level === 'severe'
                          ? status.reason || 'No trains'
                          : 'No trains listed'}
                    </p>
                  </div>
                )
              })
            ) : trains.failed ? (
              <Missing Icon={TrainFront}>Live train times paused</Missing>
            ) : (
              <>
                <span className="grid gap-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-4 w-16" />
                </span>
                <p className="text-label text-muted-foreground">Loading train times…</p>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
