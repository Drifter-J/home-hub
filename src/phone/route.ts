import { createContext, useContext, useSyncExternalStore } from 'react'

/** The address after the #, so the phone's back button and reloads keep your place. */
const subscribeToHash = (listener: () => void) => {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}
const readHash = () => location.hash.replace(/^#\/?/, '')
/** The parts of the address, such as the tab. Anything after a `?` is left for whoever it is for. */
export const useRoute = () => useSyncExternalStore(subscribeToHash, readHash).split(/[/?]/)

/** Money's address, with the group it shows. Home has no id, so it has no query. */
export const moneyAddress = (group: string | undefined) =>
  group === undefined ? '#/money' : `#/money?${new URLSearchParams({ group }).toString()}`
/** The group the address asks for. Missing for Home, and on any other tab. */
export const groupInAddress = () => new URLSearchParams(readHash().split('?')[1]).get('group') ?? undefined

/** What a message is about: something that happened, or something that didn't. */
export type Told = 'done' | 'failed'
export type Say = (text: string, how?: (() => void) | 'failed') => void
export const ToastContext = createContext<Say>(() => {})
/** `say('Done', undoIt)` shows a short message with an optional Undo. `say('Couldn’t do that', 'failed')` shows that it went wrong. */
export const useSay = () => useContext(ToastContext)
