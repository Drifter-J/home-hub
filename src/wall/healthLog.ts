/** A small diary the test page keeps, so we can see in the morning what happened overnight. */
export interface LogEntry {
  at: number
  what: string
}

export const LOG_KEY = 'wall-test-log'
const MAX_ENTRIES = 400

/** The page ticks every second. A longer silence means the phone slept or the browser paused it. */
export const GAP_MS = 15_000

export function gapMessage(lastTick: number, now: number): string | null {
  const gap = now - lastTick
  if (gap < GAP_MS) return null
  const seconds = Math.round(gap / 1000)
  return `Paused for ${seconds < 120 ? `${seconds} s` : `${Math.round(seconds / 60)} min`}`
}

export function addEntry(log: LogEntry[], entry: LogEntry): LogEntry[] {
  return [...log, entry].slice(-MAX_ENTRIES)
}

export function readLog(raw: string | null): LogEntry[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((e): e is LogEntry => typeof e?.at === 'number' && typeof e?.what === 'string')
  } catch {
    return []
  }
}
