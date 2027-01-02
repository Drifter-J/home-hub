import { pretendKeyboard } from '../tests/units/keyboard'

/** As tall as an iPhone's, with its row of suggestions. */
const HEIGHT = 336

/**
 * A pretend phone keyboard, which comes up once a field has the focus and lies over the page as a real one does. Call
 * it in a story's `beforeEach` and return what it returns, which takes the keyboard away again.
 */
export function withKeyboard() {
  const keyboard = pretendKeyboard()
  const drawn = document.createElement('div')
  drawn.textContent = 'Keyboard'
  drawn.ariaHidden = 'true'
  Object.assign(drawn.style, {
    position: 'fixed',
    inset: 'auto 0 0',
    zIndex: '70',
    height: `${HEIGHT}px`,
    display: 'grid',
    placeContent: 'center',
    background: 'var(--fill)',
    color: 'var(--ink-quiet)',
  })
  const rise = ({ target }: FocusEvent) => {
    if (!(target instanceof HTMLInputElement)) return
    document.body.append(drawn)
    keyboard.change({ height: window.innerHeight - HEIGHT })
  }
  document.addEventListener('focusin', rise)
  return () => {
    document.removeEventListener('focusin', rise)
    drawn.remove()
    keyboard.putBack()
  }
}
