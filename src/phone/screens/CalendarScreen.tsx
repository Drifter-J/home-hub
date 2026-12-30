import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useAuth, useGoogle, useHub } from '@/shared/data/store'
import type { Plan } from '@/shared/data/types'
import { addDays, clockFromMinutes, format, fromIso, isoDate, minuteOfDay, type IsoDate } from '@/shared/dates'
import { placePlans } from '@/shared/lanes'
import { OWNERS, otherPerson, ownerName, type Owner, type Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import { deletePlan, savePlan } from '../actions'
import { BottomSheet, Field, ScreenTitle, Segmented } from '../parts'
import { inputClass, ownerBg, ownerTentative } from '../styles'
import { useSay } from '../route'

const HOUR = 52
const FIRST_HOUR = 6
const LAST_HOUR = 24
/** A time field can't say 24:00, so the latest a plan can end is 23:59. */
const LAST_MINUTE = 23 * 60 + 59
const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => i + FIRST_HOUR)

const toMinutes = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}
/** Monday of the week that holds `date`. */
const weekStart = (date: Date) => addDays(date, -((date.getDay() + 6) % 7))

type Draft = Omit<Plan, 'id'> & { id?: string }

const TENTATIVE = 'Not accepted by everyone yet.'

/** A plan the hub can't change: someone else's event, a private one, or one lasting several days. */
function LockedPlan({ plan }: { plan: Draft }) {
  const when = format(fromIso(plan.date), { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="grid gap-2">
      <p>
        {when}
        {plan.start !== undefined && plan.end !== undefined
          ? `, ${clockFromMinutes(plan.start)} to ${clockFromMinutes(plan.end)}`
          : ', all day'}
      </p>
      <p className="text-muted-foreground">{ownerName[plan.owner]}</p>
      {plan.tentative && <p className="text-muted-foreground">{TENTATIVE}</p>}
      <p className="text-sm text-muted-foreground">
        This one can only be changed in Google Calendar, because it is private, has other guests or lasts several days.
      </p>
    </div>
  )
}

function PlanForm({ draft, me, onClose }: { draft: Draft; me: Person; onClose: () => void }) {
  const say = useSay()
  const { id } = draft
  const syncing = useGoogle()?.ready === true
  const [title, setTitle] = useState(draft.title)
  const [owner, setOwner] = useState<Owner>(draft.owner)
  const [date, setDate] = useState(draft.date)
  const [allDay, setAllDay] = useState(draft.start === undefined)
  const [start, setStart] = useState(clockFromMinutes(draft.start ?? 9 * 60))
  const [end, setEnd] = useState(clockFromMinutes(draft.end ?? 10 * 60))
  const startMinute = toMinutes(start)
  /* A time field can't say 24:00, so 00:00 after a later start is midnight at the end of that day. */
  const endMinute = toMinutes(end) === 0 && startMinute > 0 ? 1440 : toMinutes(end)
  const endsAfter = endMinute > startMinute
  /* A plan that is already in Google stays on its owner's calendar, so the other one is the guest. */
  const invited = otherPerson(draft.google && draft.owner !== 'both' ? draft.owner : me)
  const ready = title.trim() !== '' && date !== '' && (allDay || endsAfter)

  const save = () => {
    if (!ready) return
    const plan: Draft = {
      ...(id && { id }),
      title: title.trim(),
      owner,
      date,
      ...(draft.tentative && { tentative: draft.tentative }),
      ...(draft.google && { google: draft.google }),
      ...(!allDay && { start: startMinute, end: endMinute }),
    }
    savePlan(plan, say, id ? 'Plan saved' : 'Plan added')
    onClose()
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <Field label="Plan">
        <input
          className={inputClass}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ramen night"
        />
      </Field>
      {draft.google === 'repeat' ? (
        <p className="text-sm text-muted-foreground">
          {ownerName[owner]}. This plan repeats, and changes here are for this day only.
        </p>
      ) : (
        <Segmented
          label="Who"
          value={owner}
          onChange={setOwner}
          choices={OWNERS.map((value) => ({ value, label: ownerName[value], owner: value }))}
        />
      )}
      {draft.tentative && owner === draft.owner && <p className="text-sm text-muted-foreground">{TENTATIVE}</p>}
      {syncing && owner === 'both' && draft.owner !== 'both' && (
        <p className="text-sm text-muted-foreground">
          {invited === me ? 'You get' : `${ownerName[invited]} gets`} a Google invitation. It shows as tentative until
          it’s accepted.
        </p>
      )}
      <Field label="Date">
        <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="flex min-h-11 items-center justify-between">
        <span id="plan-all-day">All day</span>
        <Switch aria-labelledby="plan-all-day" checked={allDay} onCheckedChange={setAllDay} />
      </div>
      {!allDay && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Starts">
            <input className={inputClass} type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Ends">
            <input
              className={inputClass}
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              aria-invalid={!endsAfter}
            />
          </Field>
        </div>
      )}
      {!allDay && !endsAfter && <p className="text-sm text-muted-foreground">The end needs to be after the start.</p>}
      <div className="flex gap-2">
        {id && (
          <Button
            type="button"
            variant="secondary"

            className="flex-1"
            onClick={() => {
              deletePlan(id, say, 'Plan deleted')
              onClose()
            }}
          >
            Delete
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={!ready}>
          Save
        </Button>
      </div>
    </form>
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
  const monday = weekStart(date)
  const todays = plans.filter((p) => p.date === day)
  const allDay = todays.filter((p) => p.start === undefined)
  const timed = todays.flatMap((p) =>
    p.start !== undefined && p.end !== undefined ? [{ ...p, start: p.start, end: p.end }] : [],
  )
  const placed = placePlans(
    timed.map((p) => ({
      stored: p,
      title: p.title,
      owner: p.owner,
      start: Math.max(p.start / 60, FIRST_HOUR),
      end: Math.max(p.end / 60, FIRST_HOUR + 0.5),
    })),
  )
  const nowHour = minuteOfDay(now) / 60
  /* A new plan gets a time: the hour you tapped, the next hour today, or 9am on another day. */
  const nextHour = day === today ? Math.min(Math.floor(nowHour) + 1, 23) * 60 : 9 * 60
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
        action={
          <Button size="icon" aria-label="Add a plan" onClick={() => setDraft(fresh())}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        {format(date, { month: 'long' })}
      </ScreenTitle>

      <div className="flex items-center">
        <button
          type="button"
          aria-label="Previous week"
          className="grid size-11 place-content-center text-muted-foreground active:opacity-60"
          onClick={() => setDay(isoDate(addDays(date, -7)))}
        >
          ‹
        </button>
        <div className="grid flex-1 grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => {
            const iso = isoDate(d)
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={iso === day}
                aria-label={format(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                onClick={() => setDay(iso)}
                className="grid min-h-13 place-items-center text-xs text-muted-foreground active:opacity-60"
              >
                {format(d, { weekday: 'narrow' })}
                <span
                  className={cn(
                    'grid size-8 place-content-center rounded-full text-sm text-foreground',
                    iso === today && 'bg-secondary font-bold',
                    iso === day && 'bg-primary font-bold text-primary-foreground',
                  )}
                >
                  {d.getDate()}
                </span>
                <span
                  className={cn('size-1.5 rounded-full', plans.some((p) => p.date === iso) && 'bg-muted-foreground')}
                />
              </button>
            )
          })}
        </div>
        <button
          type="button"
          aria-label="Next week"
          className="grid size-11 place-content-center text-muted-foreground active:opacity-60"
          onClick={() => setDay(isoDate(addDays(date, 7)))}
        >
          ›
        </button>
      </div>
      {day !== today && (
        <button
          type="button"
          className="min-h-11 text-sm text-muted-foreground underline"
          onClick={() => setDay(today)}
        >
          Back to today
        </button>
      )}

      {allDay.length > 0 && (
        <div className="flex items-start gap-2 py-2">
          <span className="w-10 shrink-0 pt-2 text-xs text-muted-foreground">All day</span>
          <div className="grid flex-1 gap-1">
            {allDay.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDraft(p)}
                className={cn(
                  'min-h-9 truncate rounded-md px-2 text-left text-sm font-semibold text-primary-foreground active:opacity-70',
                  p.tentative ? ownerTentative[p.owner] : ownerBg[p.owner],
                )}
              >
                {p.title}
                {p.tentative && ' (tentative)'}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative mt-2 border-t border-border" style={{ height: HOURS.length * HOUR }}>
        {HOURS.map((hour) => (
          <button
            key={hour}
            type="button"
            aria-label={`Add a plan at ${clockFromMinutes(hour * 60)}`}
            onClick={() => setDraft(fresh(hour * 60))}
            className="absolute inset-x-0 border-b border-border text-left active:bg-muted"
            style={{ top: (hour - FIRST_HOUR) * HOUR, height: HOUR }}
          >
            <span className="absolute top-1 left-0 text-xs text-muted-foreground tabular-nums">
              {clockFromMinutes(hour * 60)}
            </span>
          </button>
        ))}
        <div className="pointer-events-none absolute inset-y-0 right-0 left-11">
          {placed.map(({ plan, left, width, more }) => {
            const { stored } = plan
            return (
              <button
                key={`${stored.id}-${more ?? 0}`}
                type="button"
                onClick={() => setDraft(stored)}
                className={cn(
                  'pointer-events-auto absolute overflow-hidden rounded-md border-2 border-background px-1.5 text-left text-sm leading-tight font-semibold text-primary-foreground active:opacity-70',
                  stored.tentative && !more ? ownerTentative[stored.owner] : ownerBg[stored.owner],
                )}
                style={{
                  top: (plan.start - FIRST_HOUR) * HOUR,
                  height: (plan.end - plan.start) * HOUR,
                  left: `${left * 100}%`,
                  width: `${width * 100}%`,
                }}
              >
                {more ? `+${more}` : stored.title}
                {!more && (
                  <span className="block text-xs font-normal">
                    {clockFromMinutes(stored.start)}
                    {stored.tentative && ' tentative'}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {day === today && nowHour >= FIRST_HOUR && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t-2 border-foreground"
            style={{ top: (nowHour - FIRST_HOUR) * HOUR }}
          />
        )}
      </div>
      {(!shared || (google && !google.ready)) && (
        <p className="py-4 text-sm text-muted-foreground">
          Google Calendar isn’t connected yet, so plans added here stay in the hub.
          {shared && (
            <a href="#/more" className="flex min-h-11 items-center underline">
              Connect it in More
            </a>
          )}
        </p>
      )}

      <BottomSheet
        open={!!draft}
        onClose={() => setDraft(null)}
        title={!draft?.id ? 'New plan' : draft.google === 'locked' ? draft.title : 'Edit plan'}
      >
        {draft?.google === 'locked' && <LockedPlan plan={draft} />}
        {draft && draft.google !== 'locked' && (
          <PlanForm key={draft.id ?? `new-${draft.start}`} draft={draft} me={me} onClose={() => setDraft(null)} />
        )}
      </BottomSheet>
    </>
  )
}
