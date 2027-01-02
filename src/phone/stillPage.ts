/** Whether a finger moving up or down here scrolls a part of the screen, such as the sheet, rather than the page. */
const scrollsPart = (event: TouchEvent) =>
  event
    .composedPath()
    .some(
      (part) =>
        part instanceof HTMLElement &&
        !part.contains(document.body) &&
        part.scrollHeight > part.clientHeight &&
        /auto|scroll/.test(getComputedStyle(part).overflowY),
    )

/** Whether this is the field being typed into, with some of its text selected: the finger may be on the selection. */
const hasSelection = (touched: EventTarget | null) =>
  touched instanceof HTMLInputElement &&
  touched === document.activeElement &&
  touched.selectionStart !== touched.selectionEnd

/**
 * Keeps the page where it is while a sheet is over it. The sheet's own lock on the page is enough for most browsers,
 * but an iPhone still slides a locked page about under a finger while its keyboard is up. So a finger only scrolls
 * what has more to show. `overscroll-contain` on those parts stops them handing the scroll on at their end. Returns
 * what lets the page go again.
 */
export function keepPageStill() {
  const hold = (event: TouchEvent) => {
    /* Two fingers zoom, and one then moves round what is zoomed in on. Neither is ever taken away. */
    if (event.touches.length > 1 || (window.visualViewport?.scale ?? 1) !== 1) return
    if (!hasSelection(event.target) && !scrollsPart(event)) event.preventDefault()
  }
  /* Not passive, or the browser wouldn't let it stop the scroll. */
  document.addEventListener('touchmove', hold, { passive: false })
  return () => document.removeEventListener('touchmove', hold)
}
