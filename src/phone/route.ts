import { createContext, useContext, useSyncExternalStore } from 'react'

/** The address after the #, so the phone's back button and reloads keep your place. */
const subscribeToHash = (listener: () => void) => {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}
const readHash = () => location.hash.replace(/^#\/?/, '')
export const useRoute = () => useSyncExternalStore(subscribeToHash, readHash).split('/')

export type Say = (text: string, undo?: () => void) => void
export const ToastContext = createContext<Say>(() => {})
/** `say('Done', undoIt)` shows a short message with an optional Undo. */
export const useSay = () => useContext(ToastContext)
