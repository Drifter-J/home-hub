/** Live trains from Transport for London. Free, and works without a key at our small volume. */
const API = 'https://api.tfl.gov.uk'

export interface Station {
  id: 'central' | 'mildmay'
  name: string
  line: string
  stop: string
  /** TfL's name for the eastbound direction at this station. Checked against live data. */
  direction: 'inbound' | 'outbound'
}

export const STATIONS: Station[] = [
  { id: 'central', name: 'East Acton', line: 'Central', stop: '940GZZLUEAN', direction: 'outbound' },
  { id: 'mildmay', name: 'Acton Central', line: 'Mildmay', stop: '910GACTNCTL', direction: 'inbound' },
]

export const arrivalsUrl = (station: Station) => `${API}/Line/${station.id}/Arrivals/${station.stop}`
export const STATUS_URL = `${API}/Line/${STATIONS.map((s) => s.id).join(',')}/Status`

export interface Train {
  /** Exact time to arrival. Also tells two trains in the same minute apart. */
  seconds: number
  minutes: number
  to: string
}

const isFields = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const tidy = (name: string) =>
  name
    .replace(/ (Underground|Rail|DLR) Station$/, '')
    .replace(/ \(London\)$/, '')
    .replace(/ Junction$/, ' Jn')

/** The next three eastbound trains. A cancelled train simply stops being listed by TfL. */
export function parseArrivals(json: unknown, station: Station): Train[] | null {
  if (!Array.isArray(json)) return null
  return json
    .flatMap((item) => {
      if (!isFields(item) || item.direction !== station.direction) return []
      const { timeToStation, destinationName } = item
      if (typeof timeToStation !== 'number' || typeof destinationName !== 'string') return []
      return [{ seconds: timeToStation, to: tidy(destinationName) }]
    })
    .sort((a, b) => a.seconds - b.seconds)
    .slice(0, 3)
    .map(({ seconds, to }) => ({ seconds, minutes: Math.max(0, Math.floor(seconds / 60)), to }))
}

export type Level = 'good' | 'minor' | 'severe' | 'ended'

export interface LineStatus {
  level: Level
  text: string
  reason: string
}

/** TfL's severity numbers: 10 is good, 9 minor, 20 closed for the night, and the rest are serious. */
const levelOf = (severity: number): Level =>
  severity === 10 || severity === 18 || severity === 19
    ? 'good'
    : severity === 9
      ? 'minor'
      : severity === 20
        ? 'ended'
        : 'severe'

const RANK: Record<Level, number> = { severe: 0, minor: 1, ended: 2, good: 3 }

const sentenceCase = (text: string) => text.charAt(0) + text.slice(1).toLowerCase()

export function parseStatus(json: unknown): Partial<Record<Station['id'], LineStatus>> | null {
  if (!Array.isArray(json)) return null
  const result: Partial<Record<Station['id'], LineStatus>> = {}
  for (const line of json) {
    if (!isFields(line) || !Array.isArray(line.lineStatuses)) continue
    const station = STATIONS.find((s) => s.id === line.id)
    if (!station) continue
    const statuses = line.lineStatuses.flatMap((s): LineStatus[] => {
      if (!isFields(s) || typeof s.statusSeverity !== 'number' || typeof s.statusSeverityDescription !== 'string')
        return []
      const reason = typeof s.reason === 'string' ? s.reason.replace(/^[^:]{0,30}:\s*/, '').trim() : ''
      return [{ level: levelOf(s.statusSeverity), text: sentenceCase(s.statusSeverityDescription), reason }]
    })
    const worst = statuses.sort((a, b) => RANK[a.level] - RANK[b.level])[0]
    if (worst) result[station.id] = worst.level === 'ended' ? { ...worst, text: 'Service ended' } : worst
  }
  return result
}

/** Train times go out of date fast. Older than this, they are hidden instead of shown wrong. */
export const TRAINS_STALE_MS = 2 * 60_000
