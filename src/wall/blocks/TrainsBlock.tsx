import type { TrainBoard } from '@/shared/live/hooks'
import { STATIONS, TRAINS_STALE_MS, type LineStatus, type Station, type Train } from '@/shared/live/trains'
import type { Live } from '@/shared/live/useLive'

/**
 * A key for each train: its destination, and which train to there it is. Seconds to arrival change
 * with every fetch, which would rebuild each row twice a minute, and TfL sometimes lists a train twice.
 */
function withKeys(trains: Train[]): { train: Train; key: string }[] {
  const seen = new Map<string, number>()
  return trains.map((train) => {
    const earlier = seen.get(train.to) ?? 0
    seen.set(train.to, earlier + 1)
    return { train, key: `${train.to}-${earlier}` }
  })
}

function StationHalf({
  station,
  trains,
  status,
  other,
}: {
  station: Station
  trains: Train[]
  status?: LineStatus
  other?: { name: string; train?: Train }
}) {
  const level = status?.level ?? 'good'
  const stopped = trains.length === 0 && level === 'severe'
  const title = (
    <>
      <strong className={`flag ${station.id}`}>{station.line}</strong> <b>{station.name}</b>
    </>
  )

  if (stopped)
    return (
      <div className="stopped">
        <h3>
          {title}
          <span>✕ No service</span>
        </h3>
        <p>
          <b>No trains from {station.name}</b>
          <small>{status?.reason || status?.text}</small>
          {other?.train && (
            <em>
              Try {other.name}: {other.train.to} in {other.train.minutes} min.
            </em>
          )}
        </p>
      </div>
    )

  return (
    <div>
      <h3>
        {title}
        {status && <span className={level}>{level === 'severe' ? `! ${status.text}` : status.text}</span>}
      </h3>
      {trains.length === 0 ? (
        <p className="quiet">{level === 'ended' ? 'No more trains tonight' : 'No trains listed'}</p>
      ) : (
        <ol>
          {withKeys(trains).map(({ train, key }) => (
            <li key={key}>
              <b>
                {train.minutes} <small>min</small>
              </b>
              <span>{train.to}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function TrainsBlock({ now, board }: { now: Date; board: Live<TrainBoard> }) {
  const fresh = board.value && now.getTime() - board.at < TRAINS_STALE_MS ? board.value : null

  if (!fresh)
    return (
      <section className="card paused" aria-label="Trains">
        <p>
          <b>Live train times paused</b>
          <small>They come back by themselves. If not, check the Wi-Fi on the Samsung.</small>
        </p>
      </section>
    )

  return (
    <section className="card trains" aria-label="Trains">
      {STATIONS.map((station) => {
        const otherStation = STATIONS.find((s) => s.id !== station.id)
        return (
          <StationHalf
            key={station.id}
            station={station}
            trains={fresh.trains[station.id]}
            status={fresh.status[station.id]}
            other={otherStation && { name: otherStation.name, train: fresh.trains[otherStation.id][0] }}
          />
        )
      })}
    </section>
  )
}
