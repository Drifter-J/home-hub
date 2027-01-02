import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type UIEvent } from 'react'
import { flushSync } from 'react-dom'
import { hourChoices, minuteChoices, nearestChoice, stepChoice, withHour, withMinute, type Choice } from './times'

/** The height of one value, in pixels: `h-12`. The column shows five, and its padding lets the first and last reach the middle. */
const ROW = 48
/** Browsers that say when a scroll has come to rest. Safari learnt to in 26.2. */
const TELLS_REST = 'onscrollend' in window
/** For the others: how long a column must be still before it is taken to have come to rest. */
const SETTLE_MS = 120

/** How far a value is from the chosen one, in rows, for `wheel-number` in index.css. */
const place = (rows: number) => (rows === 0 ? 'chosen' : rows === 1 ? 'near' : 'far')

/**
 * One column of the time picker. It scrolls and snaps by CSS alone: nothing is stored while it moves, and the
 * value in the middle is taken once it has come to rest. The numbers' size and colour follow the scroll by CSS too. Tapping a value or pressing an arrow key picks it too.
 *
 * The chosen value is the one truth. The column glides to it whenever it changes, and that glide is a scroll like
 * any other, so only a scroll the person began (a finger, a wheel, a key) may choose a value when it ends. Taking
 * the middle value from our own glide would undo the tap, key, chip or Reset that started it.
 */
function Column({ label, choices, onPick }: { label: string; choices: Choice[]; onPick: (value: number) => void }) {
  const column = useRef<HTMLDivElement>(null)
  const chosenButton = useRef<HTMLButtonElement>(null)
  /** Whether the person has moved the column since we last put it somewhere. */
  const byHand = useRef(false)
  const waiting = useRef(0)
  const drawn = useRef(false)
  const chosen = choices.findIndex((choice) => choice.chosen)

  /*
   * Brings the chosen value to the middle: at once when the column first shows, then gliding (unless Reduce Motion).
   * It takes over from any scroll still under way, so the newest choice always wins.
   */
  useLayoutEffect(() => {
    clearTimeout(waiting.current)
    byHand.current = false
    column.current?.scrollTo({ top: chosen * ROW, behavior: drawn.current ? 'auto' : 'instant' })
    drawn.current = true
  }, [chosen])

  useEffect(() => () => clearTimeout(waiting.current), [])

  const takeHold = () => {
    byHand.current = true
  }

  /* Only where the browser won't say a scroll has ended: say so once the column has been still for a moment. */
  const waitForRest = (event: UIEvent<HTMLDivElement>) => {
    if (TELLS_REST || !byHand.current) return
    const scrolled = event.currentTarget
    clearTimeout(waiting.current)
    waiting.current = window.setTimeout(() => scrolled.dispatchEvent(new Event('scrollend')), SETTLE_MS)
  }

  const rest = (event: UIEvent<HTMLDivElement>) => {
    if (!byHand.current) return
    byHand.current = false
    const scrolled = event.currentTarget
    const nearest = nearestChoice(choices, Math.round(scrolled.scrollTop / ROW))
    onPick(nearest.value)
    /* Back to a value that can be picked, when it stopped on one that can't. */
    scrolled.scrollTo({ top: nearest.row * ROW })
  }

  const step = (event: KeyboardEvent) => {
    /* Any other key is the browser's, and some of them scroll the column. */
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return takeHold()
    event.preventDefault()
    /* Drawn straight away, so the focus can follow the value to its new place. */
    flushSync(() => onPick(stepChoice(choices, event.key === 'ArrowDown' ? 1 : -1)))
    chosenButton.current?.focus({ preventScroll: true })
  }

  return (
    <div
      ref={column}
      role="radiogroup"
      aria-label={label}
      onWheel={takeHold}
      onTouchStart={takeHold}
      onTouchMove={takeHold}
      onScroll={waitForRest}
      onScrollEnd={rest}
      className="relative flex h-60 w-24 snap-y snap-mandatory [scrollbar-width:none] flex-col overflow-y-auto overscroll-contain py-24 motion-safe:scroll-smooth"
    >
      {choices.map((choice, index) => (
        <button
          key={choice.value}
          ref={choice.chosen ? chosenButton : undefined}
          type="button"
          role="radio"
          aria-checked={choice.chosen}
          aria-disabled={choice.off}
          tabIndex={choice.chosen ? 0 : -1}
          onClick={() => onPick(choice.value)}
          onKeyDown={step}
          className="grid h-12 shrink-0 snap-center place-content-center rounded-lg focus-ring-inside wheel-row"
        >
          <span
            data-place={place(Math.abs(index - chosen))}
            data-off={choice.off || undefined}
            className="wheel-number text-title font-semibold tabular-nums"
          >
            {choice.label}
          </span>
        </button>
      ))}
    </div>
  )
}

/**
 * The hour and minute columns for one time, in minutes after midnight. `after` is the start when this is an end:
 * times at or before it are greyed out and can't be picked. `onPick` is handed the change to make to the time.
 */
export function TimeColumns({
  time,
  after,
  onPick,
}: {
  time: number
  after?: number
  onPick: (change: (time: number) => number) => void
}) {
  return (
    /* A swipe here turns a wheel, even one that is already at its top, and never closes the sheet. */
    <div data-base-ui-swipe-ignore className="relative flex h-60 justify-center gap-2">
      <span aria-hidden="true" className="absolute inset-x-6 top-24 h-12 rounded-lg bg-fill" />
      <Column
        label="Hour"
        choices={hourChoices(time, after)}
        onPick={(hour) => onPick((now) => withHour(now, hour, after))}
      />
      <span aria-hidden="true" className="relative self-center pb-1 text-title font-bold">
        :
      </span>
      <Column
        label="Minute"
        choices={minuteChoices(time, after)}
        onPick={(minute) => onPick((now) => withMinute(now, minute, after))}
      />
    </div>
  )
}
