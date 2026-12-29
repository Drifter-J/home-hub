import { memo } from 'react'
import type { Plan as StoredPlan } from '@/shared/data/types'
import { addDays, clockFromMinutes, format, minuteOfDay } from '@/shared/dates'
import { ownerColour, type Owner } from '@/shared/people'
import { clock, placePlans, type PlacedPlan } from '@/shared/lanes'
import {
  FIRST_HOUR,
  GRID_DAYS,
  isTimed,
  LAST_HOUR,
  LIST_DAYS,
  plansByDate,
  plansOn,
  timePlacement,
  toGridPlans,
  progress,
  type GridPlan,
} from '../calendar'

/** Today's column is wider than the next two days'. */
const DAY_COLUMN_WIDTHS = [42, 29, 29]
const COLUMNS = DAY_COLUMN_WIDTHS.map((width) => `${width}fr`).join(' ')
/** Each listed day shows this many plans, then "+2 more". */
const MAX_LISTED_PLANS = 3

const colour = (owner: Owner) => ({ '--c': ownerColour[owner] }) as React.CSSProperties
const dayName = (date: Date) => format(date, { weekday: 'short' })

interface GridDay {
  offset: number
  plans: StoredPlan[]
}

function DayNames({ today }: { today: Date }) {
  return (
    <div className="day-names" style={{ gridTemplateColumns: COLUMNS }}>
      {GRID_DAYS.map((offset) => {
        const date = addDays(today, offset)
        return offset === 0 ? (
          <span key={offset}>Today</span>
        ) : (
          <span key={offset}>
            {dayName(date)} <em>{date.getDate()}</em>
          </span>
        )
      })}
    </div>
  )
}

function AllDayRow({ days }: { days: GridDay[] }) {
  return (
    <div className="all-day" style={{ gridTemplateColumns: COLUMNS }}>
      {days.map((day) => (
        <div key={day.offset}>
          {day.plans
            .filter((plan) => !isTimed(plan))
            .map((plan) => (
              <span key={plan.id} className={plan.tentative && 'tentative'} style={colour(plan.owner)}>
                {plan.title}
              </span>
            ))}
        </div>
      ))}
    </div>
  )
}

function PlanSlot({
  placed,
  now,
  hourHeight,
}: {
  placed: PlacedPlan<GridPlan>
  now: number | null
  hourHeight: number
}) {
  const { plan, left, width, more } = placed
  const state = progress(placed, now)
  const classes = [
    'plan',
    state === 'past' && 'past',
    state === 'current' && 'current',
    more && 'more',
    width < 1 && 'narrow',
    plan.real.tentative && !more && state !== 'past' && 'tentative',
  ]
  const time = timePlacement(placed, now)
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      style={{
        ...colour(plan.owner),
        top: (plan.start - FIRST_HOUR) * hourHeight,
        height: (plan.end - plan.start) * hourHeight,
        left: `${left * 100}%`,
        width: `${width * 100}%`,
      }}
    >
      {more ? `+${more}` : plan.title}
      {time !== 'hidden' && (
        <>
          {time === 'below' ? <br /> : ' '}
          <small>
            {clockFromMinutes(plan.real.start)}
            {plan.real.tentative && '?'}
          </small>
        </>
      )}
    </div>
  )
}

/** `now` is the hour of the day for today's column, and null for the other days. */
function DayColumn({ plans, now, hourHeight }: { plans: GridPlan[]; now: number | null; hourHeight: number }) {
  return (
    <div className={now === null ? 'day' : 'day today'}>
      {placePlans(plans).map((placed) => (
        <PlanSlot
          key={placed.more ? `more-${placed.plan.real.id}` : placed.plan.real.id}
          placed={placed}
          now={now}
          hourHeight={hourHeight}
        />
      ))}
    </div>
  )
}

function HourGrid({ days, hour, hourHeight }: { days: GridDay[]; hour: number; hourHeight: number }) {
  const showsNow = hour >= FIRST_HOUR && hour < LAST_HOUR
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i)
  return (
    <div className="hours" style={{ height: (LAST_HOUR - FIRST_HOUR) * hourHeight }}>
      {hours.map((h) => {
        /* The current time is written on the now line, so the hour label beside it would clash. */
        const coveredByNowLine = showsNow && Math.abs(hour - h) < 0.5
        return (
          <div className="hour" key={h} style={{ top: (h - FIRST_HOUR) * hourHeight }}>
            {coveredByNowLine ? '' : clock(h)}
          </div>
        )
      })}
      <div className="days" style={{ gridTemplateColumns: COLUMNS }}>
        {days.map((day) => (
          <DayColumn
            key={day.offset}
            plans={toGridPlans(day.plans.filter(isTimed))}
            now={day.offset === 0 ? hour : null}
            hourHeight={hourHeight}
          />
        ))}
      </div>
      {showsNow && (
        <div className="now" style={{ top: (hour - FIRST_HOUR) * hourHeight }}>
          <span>{clock(hour)}</span>
        </div>
      )}
    </div>
  )
}

function ListedDay({ date, plans }: { date: Date; plans: StoredPlan[] }) {
  const hiddenCount = plans.length - MAX_LISTED_PLANS
  return (
    <div>
      <h3>
        {dayName(date)} <em>{date.getDate()}</em>
      </h3>
      {plans.slice(0, MAX_LISTED_PLANS).map((plan) => (
        <p key={plan.id} className={plan.tentative && 'tentative'} style={colour(plan.owner)}>
          {plan.title}
          <small>
            {plan.start === undefined ? 'All day' : clockFromMinutes(plan.start)}
            {plan.tentative && '?'}
          </small>
        </p>
      ))}
      {hiddenCount > 0 && <i>+{hiddenCount} more</i>}
      {plans.length === 0 && <i>Free</i>}
    </div>
  )
}

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const CalendarBlock = memo(function CalendarBlock({
  now,
  plans,
  hourHeight,
}: {
  now: Date
  plans: StoredPlan[]
  hourHeight: number
}) {
  const byDate = plansByDate(plans)
  const gridDays = GRID_DAYS.map((offset) => ({ offset, plans: plansOn(byDate, now, offset) }))
  const hasAllDay = gridDays.some((day) => day.plans.some((plan) => !isTimed(plan)))

  return (
    <>
      <DayNames today={now} />
      {hasAllDay && <AllDayRow days={gridDays} />}
      <HourGrid days={gridDays} hour={minuteOfDay(now) / 60} hourHeight={hourHeight} />
      <div className="next-days">
        {LIST_DAYS.map((offset) => (
          <ListedDay key={offset} date={addDays(now, offset)} plans={plansOn(byDate, now, offset)} />
        ))}
      </div>
    </>
  )
})
