import { ownerColour, ownerName, type Owner } from '@/shared/people'
import { clock, placePlans, type Plan } from './lanes'
import { samplePlans, sampleTodos, sampleTrains, sampleWeather } from './sampleData'
import { WalkingGoat } from './WalkingGoat'
import './wall.css'

const FIRST_HOUR = 7
const LAST_HOUR = 22
const HOUR = 54
const DAY_COLUMNS = [42, 29, 29]
const LISTS: Owner[] = ['meldee', 'jaye', 'both']
const MAX_TODOS = 4
const MAX_NEXT = 3

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', options).format(date)
const colour = (owner: Owner) => ({ '--c': ownerColour[owner] }) as React.CSSProperties

function DayColumn({ plans, now }: { plans: Plan[]; now: number | null }) {
  return (
    <div className={now === null ? 'day' : 'day today'}>
      {placePlans(plans).map(({ plan, left, width, more }) => {
        const past = now !== null && plan.end <= now
        const current = now !== null && plan.start <= now && plan.end > now
        const tall = plan.end - plan.start >= 1.5
        /* A long title in a narrow slot needs both lines, so the time gives way. */
        const showTime = !more && !past && (width === 1 || tall || !plan.title.includes(' '))
        const classes = ['plan', past && 'past', current && 'current', more && 'more', width < 1 && 'narrow']
        return (
          <div
            key={`${plan.title}-${plan.start}-${more ?? 0}`}
            className={classes.filter(Boolean).join(' ')}
            style={{
              ...colour(plan.owner),
              top: (plan.start - FIRST_HOUR) * HOUR,
              height: (plan.end - plan.start) * HOUR,
              left: `${left * 100}%`,
              width: `${width * 100}%`,
            }}
          >
            {more ? `+${more}` : plan.title}
            {showTime && (
              <>
                {tall || width < 1 || now === null ? <br /> : ' '}
                <small>{clock(plan.start)}</small>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function WallView({ now }: { now: Date }) {
  const hour = now.getHours() + now.getMinutes() / 60
  const inView = hour >= FIRST_HOUR && hour < LAST_HOUR
  const lineTop = (hour - FIRST_HOUR) * HOUR

  return (
    <div className="wall">
      <div className="wall-top">
        <section className="calendar" aria-label="Calendar">
          <header>
            <b>{now.getDate()}</b>
            <div>
              <time>{clock(hour)}</time>
              {format(now, { weekday: 'long' })}, {format(now, { month: 'long', year: 'numeric' })}
            </div>
          </header>
          <WalkingGoat width={640} height={116} dot={5.2} />
          <div className="day-names" style={{ gridTemplateColumns: DAY_COLUMNS.map((c) => `${c}fr`).join(' ') }}>
            {[0, 1, 2].map((d) => (
              <span key={d}>
                {d === 0 ? 'Today' : format(addDays(now, d), { weekday: 'short' })}{' '}
                {d > 0 && <em>{addDays(now, d).getDate()}</em>}
              </span>
            ))}
          </div>
          <div className="hours" style={{ height: (LAST_HOUR - FIRST_HOUR) * HOUR }}>
            {Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => (
              <div className="hour" key={i} style={{ top: i * HOUR }}>
                {inView && Math.abs(hour - (i + FIRST_HOUR)) < 0.5 ? '' : clock(i + FIRST_HOUR)}
              </div>
            ))}
            <div className="days" style={{ gridTemplateColumns: DAY_COLUMNS.map((c) => `${c}fr`).join(' ') }}>
              {[0, 1, 2].map((d) => (
                <DayColumn key={d} plans={samplePlans[d] ?? []} now={d === 0 ? hour : null} />
              ))}
            </div>
            {inView && (
              <div className="now" style={{ top: lineTop }}>
                <span>{clock(hour)}</span>
              </div>
            )}
          </div>
          <div className="next-days">
            {[3, 4, 5, 6].map((d) => {
              const plans = samplePlans[d] ?? []
              return (
                <div key={d}>
                  <h3>
                    {format(addDays(now, d), { weekday: 'short' })} <em>{addDays(now, d).getDate()}</em>
                  </h3>
                  {plans.slice(0, MAX_NEXT).map((plan) => (
                    <p key={plan.title} style={colour(plan.owner)}>
                      {plan.title}
                      <small>{clock(plan.start)}</small>
                    </p>
                  ))}
                  {plans.length > MAX_NEXT && <i>+{plans.length - MAX_NEXT} more</i>}
                  {plans.length === 0 && <i>Free</i>}
                </div>
              )
            })}
          </div>
        </section>

        <section className="todos" aria-label="To-dos">
          {LISTS.map((owner) => (
            <div key={owner} style={colour(owner)}>
              <h2>{ownerName[owner]}</h2>
              <ul>
                {sampleTodos[owner].slice(0, MAX_TODOS).map((todo) => (
                  <li key={todo.title} className={todo.done ? 'done' : undefined}>
                    {todo.title}
                    {todo.due && <small className={todo.late ? 'late' : undefined}>{todo.due}</small>}
                  </li>
                ))}
              </ul>
              {sampleTodos[owner].length > MAX_TODOS && <i>+{sampleTodos[owner].length - MAX_TODOS} more</i>}
            </div>
          ))}
        </section>
      </div>

      <section className="weather" aria-label="Weather">
        {sampleWeather.map((w) => (
          <div key={w.when}>
            {w.when}
            <b>
              {w.icon} {w.degrees}°
            </b>
          </div>
        ))}
        <p>
          🧥 Coat + ☂️ umbrella
          <small>Rain until 11am, cold tonight</small>
        </p>
      </section>

      <section className="trains" aria-label="Trains">
        {sampleTrains.map((t) => (
          <div key={t.station}>
            <h3>
              {t.station}
              <span className={t.delayed ? 'delayed' : undefined}>{t.status}</span>
            </h3>
            <ol>
              {t.next.map(([mins, to]) => (
                <li key={mins}>
                  <b>
                    {mins} <small>min</small>
                  </b>
                  {to}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </div>
  )
}
