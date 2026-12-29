/** Live trains from Transport for London. Free, and works without a key at our small volume. */
const API = import.meta.env.VITE_TFL_API || 'https://api.tfl.gov.uk'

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

const TRAINS_SHOWN = 3

/** One arrival from TfL, or null if it is going the other way or is missing a field. */
function toTrain(item: unknown, station: Station): Train | null {
  if (!isFields(item) || item.direction !== station.direction) return null
  const { timeToStation: seconds, destinationName } = item
  if (typeof seconds !== 'number' || typeof destinationName !== 'string') return null
  return { seconds, minutes: Math.max(0, Math.floor(seconds / 60)), to: tidy(destinationName) }
}

const soonestFirst = (a: Train, b: Train) => a.seconds - b.seconds

/** The next three eastbound trains. A cancelled train simply stops being listed by TfL. */
export function parseArrivals(json: unknown, station: Station): Train[] | null {
  if (!Array.isArray(json)) return null
  const trains = json.map((item) => toTrain(item, station)).filter((train) => train !== null)
  return trains.sort(soonestFirst).slice(0, TRAINS_SHOWN)
}

export type Level = 'good' | 'minor' | 'severe' | 'ended'

export interface LineStatus {
  level: Level
  text: string
  reason: string
}

/**
 * TfL's severity numbers, as listed at https://api.tfl.gov.uk/Line/Meta/Severity
 * (see https://api-portal.tfl.gov.uk). For the Tube and Overground:
 * 10 Good Service, 18 No Issues and 19 Information mean trains are running normally;
 * 9 Minor Delays; 20 Service Closed, which is the line shut for the night;
 * everything else (0 to 8 and 11 to 17, such as 6 Severe Delays or 2 Suspended) is serious.
 */
const SEVERITY = { minorDelays: 9, goodService: 10, noIssues: 18, information: 19, serviceClosed: 20 } as const
const RUNNING_NORMALLY: number[] = [SEVERITY.goodService, SEVERITY.noIssues, SEVERITY.information]

function levelOf(severity: number): Level {
  if (RUNNING_NORMALLY.includes(severity)) return 'good'
  if (severity === SEVERITY.minorDelays) return 'minor'
  if (severity === SEVERITY.serviceClosed) return 'ended'
  return 'severe'
}

const RANK: Record<Level, number> = { severe: 0, minor: 1, ended: 2, good: 3 }

const sentenceCase = (text: string) => text.charAt(0) + text.slice(1).toLowerCase()

/** TfL starts each reason with the line's name, as in "Central Line: Minor delays…". Drop it. */
const withoutLineName = (reason: string) => reason.replace(/^[^:]{0,30}:\s*/, '').trim()

/** One of a line's statuses from TfL, or null if it is missing a field. */
function toLineStatus(item: unknown): LineStatus | null {
  if (!isFields(item)) return null
  const { statusSeverity, statusSeverityDescription, reason } = item
  if (typeof statusSeverity !== 'number' || typeof statusSeverityDescription !== 'string') return null
  return {
    level: levelOf(statusSeverity),
    text: sentenceCase(statusSeverityDescription),
    reason: typeof reason === 'string' ? withoutLineName(reason) : '',
  }
}

/** A line can have several statuses at once. The most serious is the one to show. */
function worstOf(statuses: LineStatus[]): LineStatus | undefined {
  const worst = statuses.toSorted((a, b) => RANK[a.level] - RANK[b.level])[0]
  return worst?.level === 'ended' ? { ...worst, text: 'Service ended' } : worst
}

export function parseStatus(json: unknown): Partial<Record<Station['id'], LineStatus>> | null {
  if (!Array.isArray(json)) return null
  const result: Partial<Record<Station['id'], LineStatus>> = {}
  for (const line of json) {
    if (!isFields(line) || !Array.isArray(line.lineStatuses)) continue
    const station = STATIONS.find((s) => s.id === line.id)
    const worst = worstOf(line.lineStatuses.map(toLineStatus).filter((status) => status !== null))
    if (station && worst) result[station.id] = worst
  }
  return result
}

/** Train times go out of date fast. Older than this, they are hidden instead of shown wrong. */
export const TRAINS_STALE_MS = 2 * 60_000
