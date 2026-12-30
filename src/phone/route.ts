import { createContext, useContext, useSyncExternalStore } from 'react'

/** The address after the #, so the phone's back button and reloads keep your place. */
const subscribeToHash = (listener: () => void) => {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}
const readHash = () => location.hash.replace(/^#\/?/, '')
export const useRoute = () => useSyncExternalStore(subscribeToHash, readHash).split('/')

/** What a message is about: something that happened, or something that didn't. */
export type Told = 'done' | 'failed'
export type Say = (text: string, how?: (() => void) | 'failed') => void
export const ToastContext = createContext<Say>(() => {})
/** `say('Done', undoIt)` shows a short message with an optional Undo. `say('Couldn’t do that', 'failed')` shows that it went wrong. */
export const useSay = () => useContext(ToastContext)
