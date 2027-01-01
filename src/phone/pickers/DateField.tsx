import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { format, fromIso, isoDate, type IsoDate } from '@/shared/dates'
import { ClearButton } from '@/shared/Field'
import { useNow } from '@/shared/useNow'
import { BottomSheet, ButtonRow } from '../parts'
import { inputClass, selectedClass } from '../styles'
import { dateText, monthDays, nearName, shiftDay, shiftMonth } from './months'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** How many days each arrow key moves. */
const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** Drawn only while its sheet is open, so each opening starts on the month of the date on the field. */
function DateSheet({
  value,
  today,
  onPick,
  onClear,
}: {
  value: IsoDate | undefined
  today: IsoDate
  onPick: (date: IsoDate) => void
  onClear: (() => void) | undefined
}) {
  /* The day the keyboard is on. Its month is the one shown. */
  const [cursor, setCursor] = useState(value ?? today)
  const cursorButton = useRef<HTMLButtonElement>(null)
  const { blanks, days } = monthDays(cursor)

  const move = (event: KeyboardEvent) => {
    const by = ARROWS[event.key]
    if (by === undefined) return
    event.preventDefault()
    /* Drawn straight away, so the focus can follow the day, into the next month if need be. */
    flushSync(() => setCursor((day) => shiftDay(day, by)))
    cursorButton.current?.focus()
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="tertiary"
          size="icon"
          aria-label="Previous month"
          onClick={() => setCursor((day) => shiftMonth(day, -1))}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <h3 aria-live="polite" className="text-base font-bold">
          {format(fromIso(cursor), { month: 'long', year: 'numeric' })}
        </h3>
        <Button
          variant="tertiary"
          size="icon"
          aria-label="Next month"
          onClick={() => setCursor((day) => shiftMonth(day, 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-7 justify-items-center gap-y-1">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} aria-hidden="true" className="pb-1 text-badge font-bold text-ink-quiet">
            {weekday}
          </span>
        ))}
        {days.map((day, index) => (
          <button
            key={day}
            ref={day === cursor ? cursorButton : undefined}
            type="button"
            aria-label={format(fromIso(day), { weekday: 'long', day: 'numeric', month: 'long' })}
            aria-pressed={day === value}
            aria-current={day === today ? 'date' : undefined}
            tabIndex={day === cursor ? 0 : -1}
            onClick={() => onPick(day)}
            onKeyDown={move}
            /* The 1st sits under its weekday, and the rest follow it. */
            style={{ gridColumnStart: index === 0 ? blanks + 1 : 'auto' }}
            className={cn(
              'grid size-11 place-content-center rounded-full border border-transparent text-base tabular-nums focus-ring active:opacity-80',
              day === today && 'border-edge-strong font-bold',
              day === value && selectedClass,
            )}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <ButtonRow chips>
        <Button variant="tertiary" onClick={() => onPick(today)}>
          Today
        </Button>
        <Button variant="tertiary" onClick={() => onPick(shiftDay(today, 1))}>
          Tomorrow
        </Button>
        {onClear ? (
          <Button variant="tertiary" onClick={onClear}>
            No date
          </Button>
        ) : null}
      </ButtonRow>
    </>
  )
}

/**
 * A field that shows a date in words, such as "Tuesday 29 December", and opens a sheet with a month to pick from.
 * Tapping a day picks it and closes the sheet. Give `onClear` where a date is optional: the field then has a cross
 * while it holds one, and the sheet offers "No date".
 */
export function DateField({
  id,
  label,
  value,
  onChange,
  onClear,
}: {
  /** For the name above the field, if it has one. */
  id?: string
  /** Names the field for a screen reader, and is the sheet's title. */
  label: string
  value: IsoDate | undefined
  onChange: (date: IsoDate) => void
  onClear?: () => void
}) {
  const [open, setOpen] = useState(false)
  const field = useRef<HTMLButtonElement>(null)
  const today = isoDate(useNow())
  const shown = value ? dateText(value, today) : 'No date'
  const near = value ? nearName(value, today) : null
  const close = () => setOpen(false)
  const canClear = onClear && value
  return (
    <div className="relative">
      <button
        ref={field}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}, ${shown}`}
        onClick={() => setOpen(true)}
        className={cn(
          inputClass,
          'flex items-center gap-3 text-left font-medium active:opacity-80',
          canClear && 'pr-11',
        )}
      >
        <CalendarDays aria-hidden="true" className="size-5 shrink-0 text-ink-quiet" />
        <span className={cn('min-w-0 flex-1 truncate', !value && 'text-ink-quiet')}>{shown}</span>
        {near ? <span className="text-label font-semibold text-accent">{near}</span> : null}
      </button>
      {canClear ? (
        <ClearButton
          field={label}
          onClear={() => {
            onClear()
            field.current?.focus()
          }}
        />
      ) : null}
      <BottomSheet open={open} onClose={close} title={label}>
        <DateSheet
          value={value}
          today={today}
          onPick={(date) => {
            onChange(date)
            close()
          }}
          onClear={
            onClear &&
            (() => {
              onClear()
              close()
            })
          }
        />
      </BottomSheet>
    </div>
  )
}
