import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useGoogle } from '@/shared/data/store'
import type { Plan } from '@/shared/data/types'
import { clockFromMinutes, format, fromIso } from '@/shared/dates'
import { OWNERS, otherPerson, ownerName, type Owner, type Person } from '@/shared/people'
import { deletePlan, savePlan } from '../actions'
import { BottomSheet, Field, Segmented } from '../parts'
import { DateField } from '../pickers/DateField'
import { TimeRangeField } from '../pickers/TimeField'
import { useSay } from '../route'
import { inputClass, ownerText, wellClass } from '../styles'

/** A plan being added or changed. A new one has no `id` yet. */
export type Draft = Omit<Plan, 'id'> & { id?: string }

const TENTATIVE = 'Not accepted by everyone yet.'
const note = 'text-label text-muted-foreground'

/** A plan the hub can't change: someone else's event, a private one, or one lasting several days. */
function LockedPlan({ plan }: { plan: Draft }) {
  const when = format(fromIso(plan.date), { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <>
      <div className={cn(wellClass, 'grid gap-0.5 py-3.5')}>
        <p className="font-semibold">
          {when}
          {plan.start !== undefined && plan.end !== undefined
            ? `, ${clockFromMinutes(plan.start)} to ${clockFromMinutes(plan.end)}`
            : ', all day'}
        </p>
        <p className={cn('text-label font-semibold', ownerText[plan.owner])}>{ownerName[plan.owner]}</p>
      </div>
      {plan.tentative && <p className={note}>{TENTATIVE}</p>}
      <p className={cn(note, 'flex gap-2')}>
        <Lock aria-hidden="true" className="size-4 shrink-0" />
        This one can only be changed in Google Calendar, because it is private, has other guests or lasts several days.
      </p>
    </>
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
  const [times, setTimes] = useState({ start: draft.start ?? 9 * 60, end: draft.end ?? 10 * 60 })
  const endsAfter = times.end > times.start
  /* A plan that is already in Google stays on its owner's calendar, so the other one is the guest. */
  const invited = otherPerson(draft.google && draft.owner !== 'both' ? draft.owner : me)
  const ready = title.trim() !== '' && (allDay || endsAfter)

  const save = () => {
    if (!ready) return
    const plan: Draft = {
      ...(id && { id }),
      title: title.trim(),
      owner,
      date,
      ...(draft.tentative && { tentative: draft.tentative }),
      ...(draft.google && { google: draft.google }),
      ...(!allDay && times),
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
          className={cn(inputClass, 'font-medium')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ramen night"
        />
      </Field>
      {draft.google === 'repeat' ? (
        <p className={note}>{ownerName[owner]}. This plan repeats, and changes here are for this day only.</p>
      ) : (
        <Segmented
          label="Who"
          value={owner}
          onChange={setOwner}
          choices={OWNERS.map((value) => ({ value, label: ownerName[value], owner: value }))}
        />
      )}
      {draft.tentative && owner === draft.owner && <p className={note}>{TENTATIVE}</p>}
      {syncing && owner === 'both' && draft.owner !== 'both' && (
        <p className={note}>
          {invited === me ? 'You get' : `${ownerName[invited]} gets`} a Google invitation. It shows as tentative until
          it’s accepted.
        </p>
      )}
      <DateField label="Date" value={date} onChange={setDate} />
      {/* One well for when in the day: all day, or from one time to another. */}
      <div className={wellClass}>
        <div className={cn('flex h-13 items-center justify-between', !allDay && 'border-b border-border')}>
          <span id="plan-all-day">All day</span>
          <Switch aria-labelledby="plan-all-day" checked={allDay} onCheckedChange={setAllDay} />
        </div>
        {!allDay && <TimeRangeField label="Time" value={times} onChange={setTimes} />}
      </div>
      {!allDay && !endsAfter && <p className={note}>The end needs to be after the start.</p>}
      <div className="flex gap-3">
        {id && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              deletePlan(id, say, 'Plan deleted')
              onClose()
            }}
          >
            Delete
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={!ready}>
          Save plan
        </Button>
      </div>
    </form>
  )
}

/** The sheet for one plan: a form to add or change it, or what it says when only Google can change it. */
export function PlanSheet({ draft, me, onClose }: { draft: Draft | null; me: Person; onClose: () => void }) {
  return (
    <BottomSheet
      open={!!draft}
      onClose={onClose}
      title={!draft?.id ? 'New plan' : draft.google === 'locked' ? draft.title : 'Edit plan'}
    >
      {draft?.google === 'locked' && <LockedPlan plan={draft} />}
      {draft && draft.google !== 'locked' && (
        <PlanForm key={draft.id ?? `new-${draft.start}`} draft={draft} me={me} onClose={onClose} />
      )}
    </BottomSheet>
  )
}
