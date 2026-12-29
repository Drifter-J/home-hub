import {
  arrivalsUrl,
  parseArrivals,
  parseStatus,
  STATIONS,
  STATUS_URL,
  type LineStatus,
  type Station,
  type Train,
} from './trains'
import { getJson, useLive } from './useLive'
import { parseWeather, WEATHER_EVERY_MS, WEATHER_URL } from './weather'

const loadWeather = async (signal: AbortSignal) => parseWeather(await getJson(WEATHER_URL, signal))

export interface TrainBoard {
  trains: Record<Station['id'], Train[]>
  status: Partial<Record<Station['id'], LineStatus>>
}

async function loadTrains(signal: AbortSignal): Promise<TrainBoard | null> {
  const [status, ...arrivals] = await Promise.all([
    getJson(STATUS_URL, signal),
    ...STATIONS.map((station) => getJson(arrivalsUrl(station), signal)),
  ])
  const [central, mildmay] = STATIONS.map((station, i) => parseArrivals(arrivals[i], station))
  const lines = parseStatus(status)
  if (!central || !mildmay || !lines) return null
  return { trains: { central, mildmay }, status: lines }
}

/** The forecast changes slowly; trains are checked twice a minute, well inside TfL's limits. */
export const useWeather = () => useLive(loadWeather, WEATHER_EVERY_MS)
export const useTrains = () => useLive(loadTrains, 30_000)
