/**
 * The store listens for as long as its page is open, but these tests load a fresh one each time in the same
 * page. Call this before loading it, and call what it returns afterwards, so an old store can't answer too.
 */
export function trackListeners(): () => void {
  const types = new Set(['online', 'storage', 'visibilitychange'])
  const undo: (() => void)[] = []
  for (const target of [window, document]) {
    const usual = Object.getOwnPropertyDescriptor(target, 'addEventListener')
    const add = target.addEventListener.bind(target)
    target.addEventListener = (type: string, listener: EventListenerOrEventListenerObject) => {
      add(type, listener)
      if (types.has(type)) undo.push(() => target.removeEventListener(type, listener))
    }
    undo.push(() => {
      if (usual) Object.defineProperty(target, 'addEventListener', usual)
      else Reflect.deleteProperty(target, 'addEventListener')
    })
  }
  return () => undo.forEach((step) => step())
}
