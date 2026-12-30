import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { clockFromMinutes } from '@/shared/dates'
import { BottomSheet } from '../parts'
import { TimeColumns } from './TimeColumns'
import { LENGTHS, lengthText } from './times'

/** A start and an end, in minutes after midnight. An end of 1440 is midnight at the end of the day, shown as 00:00. */
export interface TimeRange {
  start: number
  end: number
}

/** Reset puts back the time the sheet opened with. Done is the sheet's one main action. */
function SheetActions({ done, onReset, onDone }: { done: string; onReset: () => void; onDone: () => void }) {
  return (
    <div className="flex gap-3">
      <Button variant="secondary" onClick={onReset}>
        Reset
      </Button>
      <Button className="flex-1" onClick={onDone}>
        {done}
      </Button>
    </div>
  )
}

/** Drawn only while its sheet is open, so each opening starts from the time on the field. */
function TimeSheet({ opened, onDone }: { opened: number; onDone: (time: number) => void }) {
  const [time, setTime] = useState(opened)
  return (
    <>
      <TimeColumns time={time} onPick={setTime} />
      <SheetActions done="Done" onReset={() => setTime(opened)} onDone={() => onDone(time)} />
    </>
  )
}

/**
 * A chip that shows one time as `15:00` and opens a sheet to change it: as wide as its time, so a start and an
 * end sit side by side. The change is handed over on Done; closing the sheet any other way leaves the time as it was.
 */
export function TimeField({
  label,
  value,
  onChange,
}: {
  /** Names the field for a screen reader, and is the sheet's title. */
  label: string
  /** Minutes after midnight. */
  value: number
  onChange: (time: number) => void
}) {
  const [open, setOpen] = useState(false)
  const shown = clockFromMinutes(value)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}, ${shown}`}
        onClick={() => setOpen(true)}
        className={cn(buttonVariants({ variant: 'tertiary' }), 'tabular-nums')}
      >
        {shown}
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={label}>
        <TimeSheet
          opened={value}
          onDone={(time) => {
            onChange(time)
            setOpen(false)
          }}
        />
      </BottomSheet>
    </>
  )
}

const PARTS = [
  { part: 'start', label: 'Starts' },
  { part: 'end', label: 'Ends' },
] as const

function RangeSheet({ opened, onDone }: { opened: TimeRange; onDone: (range: TimeRange) => void }) {
  const [range, setRange] = useState(opened)
  const [showing, setShowing] = useState<keyof TimeRange>('start')
  const length = range.end - range.start
  return (
    <>
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border-strong bg-background p-1">
        {PARTS.map(({ part, label }) => (
          <button
            key={part}
            type="button"
            aria-pressed={part === showing}
            onClick={() => setShowing(part)}
            className={cn(
              'grid h-13 place-content-center justify-items-center rounded-lg text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              part === showing && 'bg-border text-foreground',
            )}
          >
            <span className="text-badge font-semibold">{label}</span>
            <span className="text-base font-semibold tabular-nums">{clockFromMinutes(range[part])}</span>
          </button>
        ))}
      </div>
      {/* Each part gets columns of its own, so they open at its time without gliding there from the other's. */}
      <TimeColumns
        key={showing}
        time={range[showing]}
        after={showing === 'end' ? range.start : undefined}
        onPick={(change) => setRange((now) => ({ ...now, [showing]: change(now[showing]) }))}
      />
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 text-label font-semibold text-muted-foreground">How long</legend>
        <div className="flex gap-2">
          {LENGTHS.map((minutes) => (
            <Button
              key={minutes}
              variant="tertiary"
              aria-pressed={minutes === length}
              /* A plan can't run past midnight. */
              disabled={range.start + minutes > 1440}
              onClick={() => setRange((now) => ({ ...now, end: now.start + minutes }))}
              className={cn('flex-1 px-0', minutes === length && 'bg-primary font-bold text-primary-foreground')}
            >
              {lengthText(minutes)}
            </Button>
          ))}
        </div>
      </fieldset>
      <SheetActions
        done={length > 0 ? `Done · ${lengthText(length)}` : 'Done'}
        onReset={() => setRange(opened)}
        onDone={() => onDone(range)}
      />
    </>
  )
}

/**
 * One row that shows a start and an end as `19:00 → 20:30` with the length as a badge, and opens a sheet to change
 * both. It has no edge of its own: it sits in a well, beside the rows it belongs with. In the sheet an end at or before the start can't be picked, and "How long" sets the end from the start.
 * Moving the start leaves the end alone, so the range can still come back with an end that isn't after its start.
 */
export function TimeRangeField({
  label,
  value,
  onChange,
}: {
  /** Names the field for a screen reader, and is the sheet's title. */
  label: string
  value: TimeRange
  onChange: (range: TimeRange) => void
}) {
  const [open, setOpen] = useState(false)
  const length = value.end - value.start
  const start = clockFromMinutes(value.start)
  const end = clockFromMinutes(value.end)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}, ${start} to ${end}`}
        onClick={() => setOpen(true)}
        className="flex h-13 w-full items-center gap-3 rounded-lg text-left text-base font-semibold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-80"
      >
        {start}
        <ArrowRight aria-hidden="true" className="size-5 text-muted-foreground" />
        {end}
        {length > 0 ? (
          <span className="ml-auto rounded-md bg-border px-2.5 py-0.5 text-badge font-bold text-muted-foreground">
            {lengthText(length)}
          </span>
        ) : null}
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={label}>
        <RangeSheet
          opened={value}
          onDone={(range) => {
            onChange(range)
            setOpen(false)
          }}
        />
      </BottomSheet>
    </>
  )
}
