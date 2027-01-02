import { GripVertical } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { dragRow } from './dragRow'

/** How many places each key moves a row. */
const KEYS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 }

/**
 * The grip at the end of a list's row. Dragged, it moves the row up and down its list; the up and down arrow keys
 * move it a place at a time. It takes every touch on it (`touch-none`), so dragging never scrolls the page or swipes
 * the row. Its name says where the row is, which a screen reader reads out again after each move.
 */
export function DragHandle({
  name,
  place,
  count,
  onMove,
}: {
  /** What would be moved: "Move Eggs, 2 of 3". */
  name: string
  /** Where the row is on its list, counted from 0. */
  place: number
  count: number
  /** Asked for with the new place, which may be past either end of the list. */
  onMove: (place: number) => void
}) {
  const putBack = useRef(() => {})
  /* The row can go while it is held, such as when the other phone deletes it. */
  useEffect(() => () => putBack.current(), [])

  const press = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0) return
    putBack.current()
    putBack.current = dragRow(event.currentTarget, event, onMove)
  }
  const step = (event: KeyboardEvent) => {
    const by = KEYS[event.key]
    if (by === undefined) return
    event.preventDefault()
    onMove(place + by)
  }
  return (
    /* The grip sits on the card's edge, as the circle does on the other side. */
    <button
      type="button"
      aria-label={`Move ${name}, ${place + 1} of ${count}`}
      aria-keyshortcuts="ArrowUp ArrowDown"
      onPointerDown={press}
      onKeyDown={step}
      className="-mr-3 grid size-11 shrink-0 touch-none place-content-center rounded-full text-ink-quiet focus-ring-inside select-none active:opacity-60"
    >
      <GripVertical aria-hidden="true" className="size-5" />
    </button>
  )
}
