import { useEffect, useRef } from 'react'

/* The approved Year of the Goat character. # is a big dot, + a small one, o an eye. */
const BODY = [
  '..........####.......',
  '.........##..##......',
  '..............##.....',
  '..........+++#####...',
  '...........++######..',
  '.............##o####.',
  '.............########',
  '.............######+.',
  '..+##########.###.+..',
  '.################.+..',
  '.################....',
  '.################....',
  '.################....',
  '.+##############.....',
  '..+####++++####+.....',
]
const LEGS = [
  { x: 2, near: true, phase: 0 },
  { x: 5, near: false, phase: 2 },
  { x: 10, near: false, phase: 0 },
  { x: 13, near: true, phase: 2 },
]
const WIDTH = 21
const BIG = 0.44
const SMALL = 0.27
const COLUMNS_PER_SECOND = 6
const FRAME_MS = 1000 / 24

type Dot = [x: number, y: number, radius: number]

/** `step` is 0 to 3 while walking and null while standing. */
function goat(step: number | null, blink: boolean): Dot[] {
  const dots: Dot[] = []
  const bob = step !== null && step % 2 === 1 ? -1 : 0
  BODY.forEach((row, y) =>
    [...row].forEach((mark, x) => {
      if (mark === '.' || (mark === 'o' && !blink)) return
      dots.push([x, y + bob, mark === '#' ? BIG : SMALL])
    }),
  )
  dots.push([0, 6 + bob, BIG], [0, 7 + bob, BIG], [1, 8 + bob, BIG])
  for (const leg of LEGS) {
    const phase = step === null ? 1 : (step + leg.phase) % 4
    const swing = phase === 0 ? 1 : phase === 2 ? -1 : 0
    const lifted = step !== null && phase === 3 ? 1 : 0
    for (let y = 15 + bob; y < 20 - lifted; y++)
      for (const k of [0, 1]) dots.push([leg.x + k + (y > 16 ? swing : 0), y, leg.near ? BIG : SMALL])
  }
  return dots
}

/** Walks in from the left, stops, crosses, comes back, and starts again. */
const STOPS: [column: number, pause: number][] = [
  [22, 4],
  [80, 3],
  [40, 4],
  [-WIDTH - 4, 2],
]

function whereIsIt(seconds: number) {
  const start = -WIDTH - 4
  const total = STOPS.reduce(
    ([sum, from], [to, pause]) => [sum + Math.abs(to - from) / COLUMNS_PER_SECOND + pause, to],
    [0, start],
  )[0]
  let t = seconds % total
  let from = start
  let standing = { column: start, facing: 1, walking: false }
  for (const [to, pause] of STOPS) {
    const walk = Math.abs(to - from) / COLUMNS_PER_SECOND
    const facing = to > from ? 1 : -1
    if (t < walk) return { column: Math.round(from + ((to - from) * t) / walk), facing, walking: true }
    t -= walk
    standing = { column: to, facing, walking: false }
    if (t < pause) break
    t -= pause
    from = to
  }
  return standing
}

export function WalkingGoat({ width, height, dot }: { width: number; height: number; dot: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const style = getComputedStyle(canvas)
    const gold = style.getPropertyValue('--festive')
    const line = style.getPropertyValue('--border')
    const ground = height - dot * 1.6
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches

    const draw = (seconds: number) => {
      ctx.clearRect(0, 0, width, height)
      const circle = (x: number, y: number, r: number) => {
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
      ctx.fillStyle = line
      ctx.beginPath()
      for (let x = dot / 2; x < width; x += dot) circle(x, ground + dot * 0.6, dot * 0.15)
      ctx.fill()
      const { column, facing, walking } = still ? { column: 22, facing: 1, walking: false } : whereIsIt(seconds)
      ctx.fillStyle = gold
      ctx.beginPath()
      for (const [x, y, r] of goat(walking ? ((column % 4) + 4) % 4 : null, !walking && seconds % 3.1 < 0.14))
        circle((column + (facing > 0 ? x : WIDTH - 1 - x) + 0.5) * dot, ground - (19.5 - y) * dot, r * dot)
      ctx.fill()
    }

    if (still) return draw(0)
    let frame = 0
    let last = 0
    const loop = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now
        draw(now / 1000)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [width, height, dot])

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className="block"
      role="img"
      aria-label="A small goat made of dots, walking"
    />
  )
}
