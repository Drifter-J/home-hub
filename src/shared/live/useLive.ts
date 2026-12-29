import { useEffect, useState } from 'react'

export interface Live<T> {
  value: T | null
  /** When `value` was last fetched successfully. */
  at: number
  /** The latest try failed. Without this, and with no `value`, the first answer is still on its way. */
  failed: boolean
}

const TIMEOUT_MS = 15_000 // 15 sec

export async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) })
  if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`)
  return response.json()
}

const FIRST_RETRY_MS = 10_000 // 10 sec

/** After a failure, try again soon, then less often, but never slower than the usual pace. */
export const retryDelay = (failures: number, everyMs: number) => Math.min(everyMs, FIRST_RETRY_MS * 2 ** (failures - 1))

/** How long until a value fetched at `at` is due again. Never longer than the usual pace, even if the clock was changed. */
export const untilDue = (at: number, now: number, everyMs: number) => Math.min(everyMs, Math.max(0, at + everyMs - now))

/** The last good answer from each `load`, so a screen that is opened again has it at once and needn't ask again. */
const lastGood = new Map<unknown, Live<unknown>>()

/**
 * Keeps a value fresh from the internet. On failure it keeps the last good value and its time,
 * so each screen decides how old is too old. `load` must be a stable function.
 */
export function useLive<T>(load: (signal: AbortSignal) => Promise<T | null>, everyMs: number): Live<T> {
  const [live, setLive] = useState(
    () => (lastGood.get(load) as Live<T> | undefined) ?? { value: null, at: 0, failed: false },
  )

  useEffect(() => {
    const stop = new AbortController()
    let retry: ReturnType<typeof setTimeout> | undefined
    let failures = 0

    const failed = () => {
      /* Offline, or the service is down or sent nonsense. The old value stays, and its age shows. */
      if (stop.signal.aborted) return
      failures += 1
      setLive((old) => (old.failed ? old : { ...old, failed: true }))
      retry = setTimeout(refresh, retryDelay(failures, everyMs))
    }
    const refresh = () => {
      clearTimeout(retry)
      if (document.hidden) return
      load(stop.signal).then((value) => {
        if (stop.signal.aborted) return
        if (value === null) return failed()
        failures = 0
        const latest: Live<T> = { value, at: Date.now(), failed: false }
        lastGood.set(load, latest)
        setLive(latest)
      }, failed)
    }

    const wait = untilDue(lastGood.get(load)?.at ?? 0, Date.now(), everyMs)
    if (wait === 0) refresh()
    else retry = setTimeout(refresh, wait)
    const timer = setInterval(refresh, everyMs)
    addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stop.abort()
      clearInterval(timer)
      clearTimeout(retry)
      removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load, everyMs])

  return live
}
