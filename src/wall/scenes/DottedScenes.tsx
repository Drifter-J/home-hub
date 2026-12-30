import { useEffect, useEffectEvent, useRef } from 'react'
import { ownerName, personNumber } from '@/shared/people'
import { INKS, type Dot, type Ink } from './dots'
import { nextScene, type Outside } from './pick'
import { lineUp, play, SCENES, type SceneName } from './shows'

/** As wide as the inside of the calendar's card, and tall enough for an umbrella over two heads. */
const WIDTH = 590
const HEIGHT = 160
/** The grid the dots sit on, in pixels. */
const GRID = 4.6
const FRAME_MS = 1000 / 24

const COLOUR: Record<Ink, string> = {
  meldee: `--person-${personNumber.meldee}`,
  jaye: `--person-${personNumber.jaye}`,
  goat: '--festive',
  ink: '--ink',
  quiet: '--ink-quiet',
}

/** Meldee, Jaye and the goat in short scenes made of dots, one after another. */
export function DottedScenes({ raining, night }: Outside) {
  const ref = useRef<HTMLCanvasElement>(null)
  /* Read when a scene ends, so a change in the weather picks the next scene without cutting this one short. */
  const outsideNow = useEffectEvent((): Outside => ({ raining, night }))

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const style = getComputedStyle(canvas)
    const colours = INKS.map((ink) => [ink, style.getPropertyValue(COLOUR[ink])] as const)
    const edge = style.getPropertyValue('--edge')
    const ground = HEIGHT - GRID * 1.6

    const show = (dots: Dot[]) => {
      ctx.clearRect(0, 0, WIDTH, HEIGHT)
      const circle = (x: number, y: number, r: number) => {
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
      ctx.fillStyle = edge
      ctx.beginPath()
      for (let x = GRID / 2; x < WIDTH; x += GRID) circle(x, ground + GRID * 0.6, GRID * 0.15)
      ctx.fill()
      for (const [ink, colour] of colours) {
        ctx.fillStyle = colour
        ctx.beginPath()
        for (const [column, row, radius, of] of dots)
          if (of === ink) circle((column + 0.5) * GRID, ground - (row + 0.5) * GRID, radius * GRID)
        ctx.fill()
      }
    }

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return show(lineUp())
    let frame = 0
    let last = 0
    let playing: SceneName | null = null
    let since = 0
    const loop = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now
        if (!playing || now - since >= SCENES[playing].seconds * 1000) {
          playing = nextScene(playing, outsideNow())
          since = now
        }
        show(play(playing, (now - since) / 1000))
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <canvas
      ref={ref}
      width={WIDTH}
      height={HEIGHT}
      className="block"
      role="img"
      aria-label={`${ownerName.meldee}, ${ownerName.jaye} and a goat, made of dots`}
    />
  )
}
