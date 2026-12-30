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
  showsTime,
  toGridPlans,
  progress,
  type GridPlan,
} from '../calendar'

/** Today's column is wider than the next two days'. */
const DAY_COLUMN_WIDTHS = [42, 29, 29]
const COLUMNS = DAY_COLUMN_WIDTHS.map((width) => `${width}fr`).join(' ')
/** Each listed day shows this many plans, then "+2 more". */
const MAX_LISTED_PLANS = 3
const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i)

const colour = (owner: Owner) => ({ '--c': ownerColour[owner] }) as React.CSSProperties
const dayName = (date: Date) => format(date, { weekday: 'short' })
/**
 * How far down the hour grid a time is, or how tall a length of time. The grid takes whatever height
 * the card has left, so plans are placed by share of it and not in pixels.
 */
const share = (hours: number) => `${(hours / (LAST_HOUR - FIRST_HOUR)) * 100}%`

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
          <b key={offset}>Today</b>
        ) : (
          <span key={offset}>
            {dayName(date)} {date.getDate()}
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
              <span key={plan.id} className={plan.tentative ? 'tentative' : undefined} style={colour(plan.owner)}>
                {plan.title}
              </span>
            ))}
        </div>
      ))}
    </div>
  )
}

function PlanSlot({ placed, now }: { placed: PlacedPlan<GridPlan>; now: number | null }) {
  const { plan, left, width, more } = placed
  const state = progress(placed, now)
  const narrow = width < 1
  const classes = [
    'plan',
    state === 'past' && 'past',
    state === 'current' && 'current',
    more && 'more',
    narrow && 'narrow',
    plan.real.tentative && !more && 'tentative',
  ]
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      style={{
        ...colour(plan.owner),
        top: share(plan.start - FIRST_HOUR),
        height: share(plan.end - plan.start),
        left: `${left * 100}%`,
        width: `${width * 100}%`,
      }}
    >
      <div>
        <b>{more ? `+${more}` : plan.title}</b>
        {showsTime(placed) && (
          <small>
            {clockFromMinutes(plan.real.start)}
            {/* A plan sharing its column with another only has room for when it starts. */}
            {!narrow && <span> to {clockFromMinutes(plan.real.end)}</span>}
            {plan.real.tentative && '?'}
          </small>
        )}
      </div>
    </div>
  )
}

/** `now` is the hour of the day for today's column, and null for the other days. */
function DayColumn({ plans, now }: { plans: GridPlan[]; now: number | null }) {
  const showsNow = now !== null && now >= FIRST_HOUR && now < LAST_HOUR
  return (
    <div className="day">
      {placePlans(plans).map((placed) => (
        <PlanSlot key={placed.more ? `more-${placed.plan.real.id}` : placed.plan.real.id} placed={placed} now={now} />
      ))}
      {showsNow && (
        <div className="now" role="img" aria-label={`Now, ${clock(now)}`} style={{ top: share(now - FIRST_HOUR) }} />
      )}
    </div>
  )
}

function HourGrid({ days, hour }: { days: GridDay[]; hour: number }) {
  return (
    <div className="hours">
      {HOURS.map((h) => (
        <div className="hour" key={h} style={{ top: share(h - FIRST_HOUR) }}>
          {clock(h)}
        </div>
      ))}
      <div className="days" style={{ gridTemplateColumns: COLUMNS }}>
        {days.map((day) => (
          <DayColumn
            key={day.offset}
            plans={toGridPlans(day.plans.filter(isTimed))}
            now={day.offset === 0 ? hour : null}
          />
        ))}
      </div>
    </div>
  )
}

function ListedDay({ date, plans }: { date: Date; plans: StoredPlan[] }) {
  const hiddenCount = plans.length - MAX_LISTED_PLANS
  return (
    <div>
      <h3>
        {dayName(date)} {date.getDate()}
      </h3>
      {plans.slice(0, MAX_LISTED_PLANS).map((plan) => (
        <p key={plan.id} className={plan.tentative ? 'tentative' : undefined} style={colour(plan.owner)}>
          <b>{plan.title}</b>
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
export const CalendarBlock = memo(function CalendarBlock({ now, plans }: { now: Date; plans: StoredPlan[] }) {
  const byDate = plansByDate(plans)
  const gridDays = GRID_DAYS.map((offset) => ({ offset, plans: plansOn(byDate, now, offset) }))
  const hasAllDay = gridDays.some((day) => day.plans.some((plan) => !isTimed(plan)))

  return (
    <>
      <DayNames today={now} />
      {hasAllDay && <AllDayRow days={gridDays} />}
      <HourGrid days={gridDays} hour={minuteOfDay(now) / 60} />
      <div className="next-days">
        {LIST_DAYS.map((offset) => (
          <ListedDay key={offset} date={addDays(now, offset)} plans={plansOn(byDate, now, offset)} />
        ))}
      </div>
    </>
  )
})
