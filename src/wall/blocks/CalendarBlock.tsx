import type { Plan as StoredPlan } from '@/shared/data/types'
import { addDays, clockFromMinutes, format, isoDate, minuteOfDay } from '@/shared/dates'
import { ownerColour, type Owner } from '@/shared/people'
import { clock, placePlans, type Plan } from '@/shared/lanes'

const FIRST_HOUR = 7
const LAST_HOUR = 22
const DAY_COLUMNS = [42, 29, 29]
const COLUMNS = DAY_COLUMNS.map((c) => `${c}fr`).join(' ')
const MAX_NEXT = 3

const colour = (owner: Owner) => ({ '--c': ownerColour[owner] }) as React.CSSProperties
const dayName = (date: Date) => format(date, { weekday: 'short' })

interface Timed extends StoredPlan {
  start: number
  end: number
}
const isTimed = (plan: StoredPlan): plan is Timed => plan.start !== undefined && plan.end !== undefined

/**
 * Plans outside the hours on show are pulled to the edge, so nothing is silently dropped.
 * The layout is given each plan's id in place of its title, so the real plan can be found again.
 */
const toLanes = (plans: Timed[]): Plan[] =>
  plans.map((p) => ({
    title: p.id,
    owner: p.owner,
    start: Math.min(Math.max(p.start / 60, FIRST_HOUR), LAST_HOUR - 0.5),
    end: Math.min(Math.max(p.end / 60, FIRST_HOUR + 0.5), LAST_HOUR),
  }))

function DayColumn({ plans, now, hourHeight }: { plans: Timed[]; now: number | null; hourHeight: number }) {
  const byId = new Map(plans.map((plan) => [plan.id, plan]))
  return (
    <div className={now === null ? 'day' : 'day today'}>
      {placePlans(toLanes(plans)).map(({ plan, left, width, more }) => {
        const real = byId.get(plan.title)
        if (!real) return null
        /* Whether a plan is over or under way goes by its real times, not where it had to be drawn. */
        const past = !more && now !== null && real.end / 60 <= now
        const current = !more && now !== null && real.start / 60 <= now && real.end / 60 > now
        const tall = plan.end - plan.start >= 1.5
        /* A long title in a narrow slot needs both lines, so the time gives way. */
        const showTime = !more && !past && (width === 1 || tall || !real.title.includes(' '))
        const classes = ['plan', past && 'past', current && 'current', more && 'more', width < 1 && 'narrow']
        return (
          <div
            key={more ? `more-${real.id}` : real.id}
            className={classes.filter(Boolean).join(' ')}
            style={{
              ...colour(real.owner),
              top: (plan.start - FIRST_HOUR) * hourHeight,
              height: (plan.end - plan.start) * hourHeight,
              left: `${left * 100}%`,
              width: `${width * 100}%`,
            }}
          >
            {more ? `+${more}` : real.title}
            {showTime && (
              <>
                {tall || width < 1 || now === null ? <br /> : ' '}
                <small>{clockFromMinutes(real.start)}</small>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function CalendarBlock({ now, plans, hourHeight }: { now: Date; plans: StoredPlan[]; hourHeight: number }) {
  const hour = minuteOfDay(now) / 60
  const inView = hour >= FIRST_HOUR && hour < LAST_HOUR
  const on = (offset: number) => {
    const day = isoDate(addDays(now, offset))
    return plans.filter((p) => p.date === day).sort((a, b) => (a.start ?? -1) - (b.start ?? -1))
  }
  const days = [0, 1, 2].map((offset) => ({ offset, plans: on(offset) }))
  const hasAllDay = days.some((day) => day.plans.some((p) => !isTimed(p)))

  return (
    <>
      <div className="day-names" style={{ gridTemplateColumns: COLUMNS }}>
        {[0, 1, 2].map((d) => (
          <span key={d}>
            {d === 0 ? 'Today' : dayName(addDays(now, d))} {d > 0 && <em>{addDays(now, d).getDate()}</em>}
          </span>
        ))}
      </div>
      {hasAllDay && (
        <div className="all-day" style={{ gridTemplateColumns: COLUMNS }}>
          {days.map((day) => (
            <div key={day.offset}>
              {day.plans
                .filter((p) => !isTimed(p))
                .map((p) => (
                  <span key={p.id} style={colour(p.owner)}>
                    {p.title}
                  </span>
                ))}
            </div>
          ))}
        </div>
      )}
      <div className="hours" style={{ height: (LAST_HOUR - FIRST_HOUR) * hourHeight }}>
        {Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => (
          <div className="hour" key={i} style={{ top: i * hourHeight }}>
            {inView && Math.abs(hour - (i + FIRST_HOUR)) < 0.5 ? '' : clock(i + FIRST_HOUR)}
          </div>
        ))}
        <div className="days" style={{ gridTemplateColumns: COLUMNS }}>
          {days.map((day) => (
            <DayColumn
              key={day.offset}
              plans={day.plans.filter(isTimed)}
              now={day.offset === 0 ? hour : null}
              hourHeight={hourHeight}
            />
          ))}
        </div>
        {inView && (
          <div className="now" style={{ top: (hour - FIRST_HOUR) * hourHeight }}>
            <span>{clock(hour)}</span>
          </div>
        )}
      </div>
      <div className="next-days">
        {[3, 4, 5, 6].map((d) => {
          const day = on(d)
          return (
            <div key={d}>
              <h3>
                {dayName(addDays(now, d))} <em>{addDays(now, d).getDate()}</em>
              </h3>
              {day.slice(0, MAX_NEXT).map((plan) => (
                <p key={plan.id} style={colour(plan.owner)}>
                  {plan.title}
                  <small>{plan.start === undefined ? 'All day' : clockFromMinutes(plan.start)}</small>
                </p>
              ))}
              {day.length > MAX_NEXT && <i>+{day.length - MAX_NEXT} more</i>}
              {day.length === 0 && <i>Free</i>}
            </div>
          )
        })}
      </div>
    </>
  )
}
