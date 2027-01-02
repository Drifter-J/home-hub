/** What the browser says about the part of the page that can be seen. */
interface Seen {
  height: number
  offsetTop: number
  scale: number
}

/**
 * A pretend phone keyboard, for the unit tests and the stories: no test browser has a real one. It stands in for the
 * browser's own account of how much of the page can be seen. `change` says what can be seen from now on, and
 * `putBack` gives the browser its own account again.
 */
export function pretendKeyboard() {
  const own = Object.getOwnPropertyDescriptor(window, 'visualViewport')
  const seen = Object.assign(new EventTarget(), {
    width: window.innerWidth,
    height: window.innerHeight,
    offsetLeft: 0,
    offsetTop: 0,
    pageLeft: 0,
    pageTop: 0,
    scale: 1,
  })
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: seen })
  return {
    change: (now: Partial<Seen>, event: 'resize' | 'scroll' = 'resize') => {
      Object.assign(seen, now)
      seen.dispatchEvent(new Event(event))
    },
    putBack: () => {
      if (own) Object.defineProperty(window, 'visualViewport', own)
      else Reflect.deleteProperty(window, 'visualViewport')
    },
  }
}
