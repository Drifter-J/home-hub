import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAuth, useGoogle, useHub } from '@/shared/data/store'
import type { Plan } from '@/shared/data/types'
import { addDays, clockFromMinutes, format, fromIso, isoDate, minuteOfDay, type IsoDate } from '@/shared/dates'
import { placePlans } from '@/shared/lanes'
import type { Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import {
  blockText,
  dotsByDay,
  dotsText,
  FIRST_HOUR,
  isTimed,
  LAST_HOUR,
  onTimeline,
  weekOf,
  type DayDots,
} from '../calendar'
import { Card, ScreenTitle } from '../parts'
import { cardClass, ownerBg, ownerDashed, ownerText, ownerTint } from '../styles'
import { calendarSummary } from '../summary'
import { PlanSheet, type Draft } from './PlanSheet'

/** The height of an hour, in pixels. */
const HOUR = 50
/** The space left between one plan and the next, in pixels. */
const GAP = 4
/** The latest a new plan is given as its end. */
const LAST_MINUTE = 23 * 60 + 59
const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => i + FIRST_HOUR)
const dayWords = { weekday: 'long', day: 'numeric', month: 'long' } as const

/** What every plan on the day shares: the owner's tint, or a dashed outline until everyone has accepted. */
const planClass = (plan: Plan) =>
  cn(
    'rounded-lg border text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-70',
    plan.tentative ? ownerDashed[plan.owner] : ownerTint[plan.owner],
  )

/** The chosen week: a row to change week, then its seven days with a dot for each of a day's plans. */
function WeekStrip({
  day,
  today,
  dots,
  onPick,
}: {
  day: IsoDate
  today: IsoDate
  dots: Map<IsoDate, DayDots>
  onPick: (day: IsoDate) => void
}) {
  const shift = (days: number) => onPick(isoDate(addDays(fromIso(day), days)))
  return (
    <Card aria-label="Week" className="grid gap-2 p-2.5">
      <div className="flex items-center justify-between gap-3">
        <Button variant="tertiary" size="icon" aria-label="Previous week" onClick={() => shift(-7)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        {day === today ? (
          <p className="text-label font-semibold text-muted-foreground">This week</p>
        ) : (
          <Button variant="quiet" onClick={() => onPick(today)}>
            Back to today
          </Button>
        )}
        <Button variant="tertiary" size="icon" aria-label="Next week" onClick={() => shift(7)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-7">
        {weekOf(day).map((iso) => {
          const date = fromIso(iso)
          const plans = dots.get(iso)
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={iso === day}
              aria-current={iso === today ? 'date' : undefined}
              aria-label={format(date, dayWords)}
              aria-describedby={plans ? `plans-${iso}` : undefined}
              onClick={() => onPick(iso)}
              className="group flex flex-col items-center gap-1.25 rounded-lg py-0.5 outline-none active:opacity-70"
            >
              <span className="text-badge font-medium text-muted-foreground">
                {format(date, { weekday: 'narrow' })}
              </span>
              <span
                className={cn(
                  'grid size-9.5 place-content-center rounded-full border border-transparent font-medium tabular-nums group-focus-visible:ring-3 group-focus-visible:ring-ring/50',
                  /* Today wears a ring, so it can be told from the chosen day by more than its colour. */
                  iso === today && 'border-input font-bold',
                  iso === day && 'border-me bg-me font-bold text-primary-foreground',
                )}
              >
                {date.getDate()}
              </span>
              <span id={`plans-${iso}`} className="flex h-1.25 gap-0.5">
                {plans ? <span className="sr-only">{dotsText(plans)}</span> : null}
                {plans?.dots.map((dot) => (
                  <span key={dot.id} className={cn('size-1.25 rounded-full', ownerBg[dot.owner])} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

/** One day: its all-day plans, then every hour from 06:00 with the timed plans laid over them. */
function DayPlans({
  plans,
  weekday,
  nowMinute,
  onOpen,
  onAdd,
}: {
  plans: Plan[]
  weekday: string
  /** The minute of the day to draw the "now" line at. Leave it out on any day but today. */
  nowMinute: number | undefined
  onOpen: (plan: Plan) => void
  onAdd: (start: number) => void
}) {
  const allDay = plans.filter((plan) => !isTimed(plan))
  const placed = placePlans(onTimeline(plans.filter(isTimed)))
  return (
    <>
      {allDay.map((plan) => (
        <button
          key={plan.id}
          type="button"
          onClick={() => onOpen(plan)}
          className={cn(planClass(plan), 'flex min-h-11 items-center justify-between gap-3 px-3')}
        >
          <span className="truncate text-summary font-semibold">{plan.title}</span>
          <span className={cn('shrink-0 text-badge', ownerText[plan.owner])}>
            All day{plan.tentative && ', tentative'}
          </span>
        </button>
      ))}

      <section aria-label={`${weekday}’s plans`} className="relative mx-1" style={{ height: HOURS.length * HOUR }}>
        {HOURS.map((hour) => (
          <button
            key={hour}
            type="button"
            aria-label={`Add a plan at ${clockFromMinutes(hour * 60)}`}
            onClick={() => onAdd(hour * 60)}
            className="absolute inset-x-0 border-t border-border pt-1 text-left align-top outline-none focus-visible:bg-muted active:bg-muted"
            style={{ top: (hour - FIRST_HOUR) * HOUR, height: HOUR }}
          >
            <span className="block h-full text-badge text-muted-foreground tabular-nums">
              {clockFromMinutes(hour * 60)}
            </span>
          </button>
        ))}
        <div className="pointer-events-none absolute inset-y-0 right-0 left-13">
          {placed.map(({ plan, left, width, more }) => {
            const { stored } = plan
            const narrow = width < 1
            /* Under an hour there is one line, so the time sits beside the title. */
            const short = plan.end - plan.start < 1
            return (
              <button
                key={`${stored.id}-${more ?? 0}`}
                type="button"
                onClick={() => onOpen(stored)}
                className={cn(
                  planClass(more ? { ...stored, tentative: undefined } : stored),
                  'pointer-events-auto absolute flex overflow-hidden px-3',
                  short || more ? 'items-center gap-2' : 'flex-col gap-px py-1.5',
                  more && 'justify-center px-0',
                )}
                style={{
                  top: (plan.start - FIRST_HOUR) * HOUR + GAP / 2,
                  height: (plan.end - plan.start) * HOUR - GAP,
                  left: `${left * 100}%`,
                  /* The last plan across reaches the edge. The others leave a gap before the next. */
                  width: `calc(${width * 100}% - ${left + width < 0.99 ? GAP : 0}px)`,
                }}
              >
                <span className="truncate text-summary leading-4.5 font-semibold">
                  {more ? `+${more}` : stored.title}
                </span>
                {!more && (
                  <span className={cn('shrink-0 truncate text-badge tabular-nums', ownerText[stored.owner])}>
                    {blockText(stored, narrow)}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {nowMinute !== undefined && nowMinute >= FIRST_HOUR * 60 && (
          <p
            className="pointer-events-none absolute inset-x-0 flex -translate-y-1/2 items-center gap-1"
            style={{ top: (nowMinute / 60 - FIRST_HOUR) * HOUR }}
          >
            <span className="rounded-md bg-me px-1.5 py-px text-badge font-bold text-primary-foreground tabular-nums">
              <span className="sr-only">Now, </span>
              {clockFromMinutes(nowMinute)}
            </span>
            <span className="h-0.5 flex-1 rounded-full bg-me" />
          </p>
        )}
      </section>
    </>
  )
}

export function CalendarScreen({ me }: { me: Person }) {
  const shared = useAuth().status !== 'local'
  const google = useGoogle()
  const plans = useHub((d) => d.plans)
  const now = useNow()
  const today = isoDate(now)
  const [day, setDay] = useState<IsoDate>(today)
  const [draft, setDraft] = useState<Draft | null>(null)

  const date = fromIso(day)
  const todays = plans.filter((p) => p.date === day)
  const nowMinute = minuteOfDay(now)
  /* A new plan gets a time: the hour you tapped, the next hour today, or 9am on another day. */
  const nextHour = day === today ? Math.min(Math.floor(nowMinute / 60) + 1, 23) * 60 : 9 * 60
  const fresh = (start = nextHour): Draft => ({
    title: '',
    owner: me,
    date: day,
    start,
    end: Math.min(start + 60, LAST_MINUTE),
  })

  return (
    <>
      <ScreenTitle
        summary={calendarSummary(format(date, dayWords), todays.length)}
        action={
          <Button size="icon" aria-label="Add a plan" onClick={() => setDraft(fresh())}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        {format(date, { month: 'long' })}
      </ScreenTitle>

      <div className="flex flex-col gap-3.5">
        <WeekStrip day={day} today={today} dots={dotsByDay(plans)} onPick={setDay} />
        <DayPlans
          plans={todays}
          weekday={format(date, { weekday: 'long' })}
          nowMinute={day === today ? nowMinute : undefined}
          onOpen={setDraft}
          onAdd={(start) => setDraft(fresh(start))}
        />
        {(!shared || (google && !google.ready)) && (
          <p className={cn(cardClass, 'text-summary text-muted-foreground')}>
            Google Calendar isn’t connected yet, so plans added here stay in the hub.
            {shared && (
              <a
                href="#/more"
                className="flex min-h-11 items-center font-semibold text-me outline-none focus-visible:underline active:opacity-70"
              >
                Connect it in More
              </a>
            )}
          </p>
        )}
      </div>

      <PlanSheet draft={draft} me={me} onClose={() => setDraft(null)} />
    </>
  )
}
