/**
 * How near the top or bottom of the screen the finger is when the page starts to scroll. It clears the tab bar, which
 * reaches 114px up an iPhone with a home bar.
 */
const NEAR_EDGE = 128
/** How far towards that edge the finger has to have moved since the press. One that is only held wobbles a little. */
const MEANT = 8
/** How far the page then scrolls in each frame, in pixels. */
const SCROLL_STEP = 8

const total = (heights: number[]) => heights.reduce((sum, height) => sum + height, 0)

/** How many rows a row has passed after moving `by` towards them. It passes one when it covers half of it. */
function passed(heights: number[], by: number): number {
  let edge = 0
  return heights.filter((height) => {
    edge += height
    return by > edge - height / 2
  }).length
}

/** The place a row lands in when it is let go `by` pixels below where it was, or above when `by` is negative. */
const landing = (heights: number[], from: number, by: number): number =>
  from + passed(heights.slice(from + 1), by) - passed(heights.slice(0, from).toReversed(), -by)

/**
 * Lets a finger or a mouse that has pressed `handle` move its row up and down the list it is in. The others step
 * aside, and the page scrolls when the finger has been moved near the top or bottom of the screen. `drop` is told the
 * row's new place once it is let go, and nothing if the phone takes the touch away, as a call does.
 *
 * The rows are moved by style, never by React's state, so nothing is drawn again while the finger moves. Each is
 * marked `data-drag`, as `held` or `aside`, for its looks. Answers with a function that puts everything back.
 */
export function dragRow(
  handle: HTMLElement,
  pressed: { pointerId: number; clientY: number },
  drop: (place: number) => void,
): () => void {
  const list = handle.closest('ul')
  const rows = Array.from(document.querySelectorAll('li')).filter((row) => row.parentElement === list)
  const from = rows.findIndex((row) => row.contains(handle))
  const heights = rows.map((row) => row.getBoundingClientRect().height)
  const height = total(heights.slice(from, from + 1))
  const roomAbove = total(heights.slice(0, from))
  const roomBelow = total(heights.slice(from + 1))
  const start = pressed.clientY + window.scrollY
  const listening = new AbortController()
  let finger = pressed.clientY
  let place = from
  let frame = 0

  /* Measured down the page, not the screen, so the row stays under the finger while the page scrolls. */
  const moved = () => finger + window.scrollY - start

  const draw = () => {
    /* A row can't leave its list. */
    const by = Math.min(Math.max(moved(), -roomAbove), roomBelow)
    place = landing(heights, from, by)
    rows.forEach((row, index) => {
      const aside = index > from && index <= place ? -height : index < from && index >= place ? height : 0
      row.style.transform = `translateY(${index === from ? by : aside}px)`
    })
  }

  const everyFrame = () => {
    /* Where the finger is isn't enough: a row can be pressed near an edge, and scrolling would then move it unasked. */
    const towardsBottom = finger - pressed.clientY
    if (finger > window.innerHeight - NEAR_EDGE && towardsBottom > MEANT && moved() < roomBelow)
      window.scrollBy(0, SCROLL_STEP)
    if (finger < NEAR_EDGE && towardsBottom < -MEANT && moved() > -roomAbove) window.scrollBy(0, -SCROLL_STEP)
    draw()
    frame = requestAnimationFrame(everyFrame)
  }

  const putBack = () => {
    /* Only once: by the second time, the same rows may be stepping aside for another. */
    if (listening.signal.aborted) return
    listening.abort()
    cancelAnimationFrame(frame)
    for (const row of rows) {
      row.style.transform = ''
      delete row.dataset.drag
    }
  }

  const listen = (type: 'pointermove' | 'pointerup' | 'pointercancel', heard: (event: PointerEvent) => void) =>
    window.addEventListener(
      type,
      (event) => {
        /* Another finger on the screen has no say in this. */
        if (event.pointerId === pressed.pointerId) heard(event)
      },
      { signal: listening.signal, passive: true },
    )
  listen('pointermove', (event) => {
    finger = event.clientY
  })
  listen('pointercancel', putBack)
  listen('pointerup', (event) => {
    finger = event.clientY
    draw()
    /* Saving draws the list in its new order before the next frame, so the rows are never seen to jump back. */
    putBack()
    /* The other phone may have taken some off the list since the press. Those no longer count. */
    const above = rows.filter((_, index) => index !== from).slice(0, place)
    drop(above.filter((row) => row.isConnected).length)
  })

  rows.forEach((row, index) => {
    row.dataset.drag = index === from ? 'held' : 'aside'
  })
  everyFrame()
  return putBack
}
