import { useCallback, useEffect, useRef, useState } from 'react'
import { addEntry, gapMessage, LOG_KEY, readLog, type LogEntry } from './healthLog'
import { useHub } from '@/shared/data/store'
import { clockFromMinutes } from '@/shared/dates'
import { isWallOn } from './schedule'
import { defaultRotation, fitScale, nextRotation, parseRotation, WALL_HEIGHT, WALL_WIDTH, type Rotation } from './stage'
import { WallView } from './WallView'

const params = new URLSearchParams(location.search)
/** `?on=always` ignores the usual times, so the overnight heat test can run with the picture showing. */
const alwaysOn = params.get('on') === 'always'
const ROTATION_KEY = 'wall-rotation'

interface BatteryLike {
  level: number
  charging: boolean
}
type NavigatorWithBattery = Navigator & { getBattery?: () => Promise<BatteryLike> }

const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* Storage can be full or blocked. The wall must keep going without it. */
    }
  },
}

function useSize() {
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => {
    const update = () => setSize({ w: innerWidth, h: innerHeight })
    addEventListener('resize', update)
    return () => removeEventListener('resize', update)
  }, [])
  return size
}

function useHealth() {
  const [log, setLog] = useState<LogEntry[]>(() =>
    addEntry(readLog(store.get(LOG_KEY)), { at: Date.now(), what: `Page started, ${innerWidth} × ${innerHeight}` }),
  )
  const [now, setNow] = useState(() => new Date())
  const [fps, setFps] = useState(0)
  const [battery, setBattery] = useState('Not available')
  const [startedAt] = useState(() => Date.now())
  const frames = useRef(0)

  const note = useCallback((what: string) => {
    const at = Date.now()
    setLog((old) => addEntry(old, { at, what }))
  }, [])

  useEffect(() => store.set(LOG_KEY, JSON.stringify(log)), [log])

  /** Catch up at once instead of waiting for the next tick. */
  const refresh = useCallback(() => setNow(new Date()), [])

  const clear = useCallback(() => setLog([]), [])

  useEffect(() => {
    const seen = () => note(document.hidden ? 'Page hidden' : 'Page visible')
    const online = () => note('Wi-Fi back')
    const offline = () => note('Wi-Fi lost')
    document.addEventListener('visibilitychange', seen)
    addEventListener('online', online)
    addEventListener('offline', offline)
    return () => {
      document.removeEventListener('visibilitychange', seen)
      removeEventListener('online', online)
      removeEventListener('offline', offline)
    }
  }, [note])

  useEffect(() => {
    let frame = 0
    const count = () => {
      frames.current++
      frame = requestAnimationFrame(count)
    }
    frame = requestAnimationFrame(count)
    let last = Date.now()
    let lastHour = new Date().getHours()
    const tick = setInterval(async () => {
      const t = Date.now()
      const gap = gapMessage(last, t)
      if (gap) note(gap)
      const rate = Math.round((frames.current * 1000) / Math.max(1, t - last))
      frames.current = 0
      last = t
      setFps(rate)
      const date = new Date(t)
      setNow(date)
      if (date.getHours() !== lastHour) {
        lastHour = date.getHours()
        const b = await (navigator as NavigatorWithBattery).getBattery?.().catch(() => undefined)
        const text = b ? `, battery ${Math.round(b.level * 100)}%${b.charging ? ' charging' : ''}` : ''
        note(`Hourly check: ${gap ? 'just resumed' : `${rate} frames a second`}${text}`)
        if (b) setBattery(`${Math.round(b.level * 100)}%${b.charging ? ', charging' : ''}`)
      }
    }, 1000)
    return () => {
      cancelAnimationFrame(frame)
      clearInterval(tick)
    }
  }, [note])

  /* The hourly check changes this value too, so it has to be state. */
  // oxlint-disable-next-line home-hub/no-load-in-effect
  useEffect(() => {
    ;(navigator as NavigatorWithBattery)
      .getBattery?.()
      .then((b) => setBattery(`${Math.round(b.level * 100)}%${b.charging ? ', charging' : ''}`))
      .catch(() => setBattery('Not available'))
  }, [])

  return { log, now, fps, battery, startedAt, note, clear, refresh }
}

/**
 * Keeps the screen awake while the wall is on, and says whether that worked. While the wall is off nothing is held,
 * so the device's own screen time-out can switch the screen off.
 */
function useScreenAwake(on: boolean) {
  const [awake, setAwake] = useState('Checking')
  useEffect(() => {
    if (!on) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const ask = async () => {
      if (!('wakeLock' in navigator)) return setAwake('Not available on this address')
      if (document.hidden) return
      try {
        const got = await navigator.wakeLock.request('screen')
        if (stopped) return void got.release()
        lock = got
        setAwake('Yes')
        got.addEventListener('release', () => !stopped && setAwake('Lost'))
      } catch {
        setAwake('Refused')
      }
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [on])
  return awake
}

const time = (at: number) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(
    at,
  )

export default function WallTest() {
  const { w, h } = useSize()
  const health = useHealth()
  const [chosen, setChosen] = useState<Rotation | null>(() =>
    parseRotation(params.get('rotate') ?? store.get(ROTATION_KEY)),
  )
  const [panel, setPanel] = useState(params.has('panel'))
  const [wokenAt, setWokenAt] = useState<Date | null>(null)
  const rotation = chosen ?? defaultRotation(w, h)
  const scale = fitScale(w, h, rotation)
  const { wallTimes, wakeMinutes } = useHub((d) => d.settings)
  const on = alwaysOn || isWallOn(health.now, wallTimes, wakeMinutes, wokenAt)
  const awake = useScreenAwake(on)
  const { note } = health

  const wasOn = useRef(on)
  useEffect(() => {
    if (wasOn.current !== on) note(on ? 'Wall on' : 'Wall off')
    wasOn.current = on
  }, [on, note])

  const wake = () => {
    if (!on) {
      note('Woken by touch')
      setWokenAt(new Date())
      health.refresh()
      return
    }
    setPanel((p) => !p)
  }
  const turn = () => {
    const next = nextRotation(rotation)
    setChosen(next)
    store.set(ROTATION_KEY, String(next))
  }
  const fullScreen = () => document.documentElement.requestFullscreen?.().catch(() => note('Full screen refused'))

  const minutesUp = Math.floor((health.now.getTime() - health.startedAt) / 60_000)
  const facts: [string, string][] = [
    [
      'Running for',
      minutesUp < 60 ? `${Math.max(0, minutesUp)} min` : `${Math.floor(minutesUp / 60)} h ${minutesUp % 60} min`,
    ],
    ['Frames a second', String(health.fps)],
    ['Kept awake', awake],
    ['Battery', health.battery],
    ['Screen', `${w} × ${h}, turned ${rotation}°`],
    [
      'Wall times',
      alwaysOn
        ? 'Always on for this test'
        : wallTimes.map((p) => `${clockFromMinutes(p.from)}–${clockFromMinutes(p.to)}`).join(', ') || 'Off until woken',
    ],
  ]

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <button
        type="button"
        onClick={wake}
        aria-label={on ? 'Open or close the test panel' : 'Wake the wall'}
        className="absolute inset-0 cursor-pointer"
      />
      {on && (
        <div
          className="pointer-events-none absolute top-1/2 left-1/2"
          style={{
            width: WALL_WIDTH,
            height: WALL_HEIGHT,
            transform: `translate(-50%, -50%) rotate(${rotation}deg) scale(${scale})`,
          }}
        >
          <WallView now={health.now} />
          {panel && (
            <div className="pointer-events-auto absolute inset-x-10 bottom-[400px] z-10 rounded-3xl border-2 border-edge-strong bg-card p-10 text-[28px] shadow-2xl">
              <h2 className="mb-5 text-[40px] font-bold tracking-tight">Wall test</h2>
              <dl className="grid grid-cols-[300px_1fr] gap-y-2">
                {facts.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-quiet">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="my-7 flex flex-wrap gap-4">
                {(
                  [
                    ['Turn', turn],
                    ['Full screen', fullScreen],
                    ['Clear log', health.clear],
                    ['Close', () => setPanel(false)],
                  ] as const
                ).map(([label, act]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => void act()}
                    className="cursor-pointer rounded-2xl border-2 border-edge-strong px-7 py-4 font-semibold"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <ol className="max-h-[420px] overflow-y-auto border-t-2 border-edge pt-4 text-[24px]">
                {[...health.log].reverse().map((e) => (
                  <li key={`${e.at}-${e.what}`} className="grid grid-cols-[230px_1fr] py-1">
                    <span className="text-ink-quiet tabular-nums">{time(e.at)}</span>
                    {e.what}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
