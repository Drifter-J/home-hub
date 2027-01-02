/** A browser's own toolbar hides a little of the page too. Only what hides more than this is a keyboard. */
const LEAST_KEYBOARD = 60

/**
 * Keeps a sheet above the phone's keyboard. A keyboard lies over the page without making it any shorter, so what is
 * fixed to the bottom of the screen ends up behind it. While one is up, this tells the sheet's CSS how far to rise
 * (`--keyboard-rise`) and how much of the screen is left (`--keyboard-room`), and scrolls the sheet to the field being
 * typed into. Without one it sets neither. Give it to the sheet as its `ref`: it listens until the sheet is gone.
 */
export function aboveKeyboard(sheet: HTMLElement | null) {
  const visible = window.visualViewport
  if (!sheet || !visible) return
  /** Says whether a keyboard is up. */
  const place = () => {
    const hidden = window.innerHeight - visible.height
    /* Zooming in hides some of the page as well, and that is no keyboard. */
    if (visible.scale !== 1 || hidden <= LEAST_KEYBOARD) {
      sheet.style.removeProperty('--keyboard-rise')
      sheet.style.removeProperty('--keyboard-room')
      return false
    }
    /* An iPhone may also slide the page up to show a field, and then less of what is hidden is at the bottom. */
    sheet.style.setProperty('--keyboard-rise', `${Math.max(0, hidden - visible.offsetTop)}px`)
    sheet.style.setProperty('--keyboard-room', `${visible.height}px`)
    return true
  }
  const placeAndShowField = () => {
    const field = document.activeElement
    if (!place() || !field || field === sheet || !sheet.contains(field)) return
    /* To the middle, as an iPhone does. Not with `scrollIntoView`, which can move the page behind the sheet too. */
    const { top, bottom } = field.getBoundingClientRect()
    const room = sheet.getBoundingClientRect()
    sheet.scrollTop += (top + bottom - room.top - room.bottom) / 2
  }
  place()
  visible.addEventListener('resize', placeAndShowField)
  visible.addEventListener('scroll', place, { passive: true })
  return () => {
    visible.removeEventListener('resize', placeAndShowField)
    visible.removeEventListener('scroll', place)
  }
}
