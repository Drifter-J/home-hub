import type { Person } from '@/shared/people'

/** What a dot is coloured as. The canvas turns each into a colour from `index.css`. */
export type Ink = Person | 'goat' | 'ink' | 'quiet'
export const INKS: Ink[] = ['quiet', 'ink', 'goat', 'meldee', 'jaye']

/** A column from the left, a row up from the ground, and a radius as a share of the grid. */
export type Dot = [column: number, row: number, radius: number, ink: Ink]
export const BIG = 0.44
export const SMALL = 0.27

export const clamp = (value: number) => Math.max(0, Math.min(1, value))
/** How far `t` is from `from` to `to`, as 0 to 1. */
export const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from))
export const between = (t: number, from: number, to: number) => t >= from && t < to
export const mod = (value: number, by: number) => ((value % by) + by) % by
/** The height of a jump that starts at `start` and lasts `seconds`. */
export const hop = (t: number, start: number, seconds: number, height: number) =>
  height * 4 * span(t, start, start + seconds) * (1 - span(t, start, start + seconds))
/** The same scatter every time, so stars and raindrops don't jump about between frames. */
export const scatter = (seed: number) => mod(Math.sin(seed * 127.1) * 43758.5453, 1)

/** One frame of a scene, as a dot display: one dot per cell, and the last one put there wins. */
export class Stage {
  readonly #cells = new Map<number, Dot>()
  /** Seconds since the scene began. */
  readonly t: number

  constructor(t: number) {
    this.t = t
  }

  put(x: number, y: number, radius: number, ink: Ink) {
    const column = Math.round(x)
    const row = Math.round(y)
    if (row < 0) return
    this.#cells.set(column * 1000 + row, [column, row, radius, ink])
  }

  /** Empties a cell, for something in front that has a gap in it. */
  clear(column: number, row: number) {
    this.#cells.delete(column * 1000 + row)
  }

  line(x0: number, y0: number, x1: number, y1: number, radius: number, ink: Ink) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= steps; i++) this.put(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, radius, ink)
  }

  /** Rows run top to bottom: # is a big dot, + a small one. `top` is the row the first one lands on. */
  sprite(rows: string[], x: number, top: number, ink: Ink) {
    for (const [i, row] of rows.entries())
      for (const [k, mark] of [...row].entries())
        if (mark !== '.') this.put(x + k, top - i, mark === '#' ? BIG : SMALL, ink)
  }

  /** True for a moment every `every` seconds. */
  blinks(offset: number, every: number) {
    return mod(this.t + offset, every) < 0.14
  }

  get dots(): Dot[] {
    return [...this.#cells.values()]
  }
}

/** Where something is, how fast it is going in columns a second, and which way it faces. */
export interface Place {
  x: number
  v: number
  f: 1 | -1
}
type Stop = [seconds: number, column: number]

/** Moves at a steady pace from each stop to the next, and waits where two in a row are the same column. */
export function track(t: number, first: Stop, ...rest: Stop[]): Place {
  const time = Math.max(t, first[0])
  let from = first
  let f: 1 | -1 = 1
  for (const to of rest) {
    if (to[1] !== from[1]) f = to[1] > from[1] ? 1 : -1
    if (time < to[0]) {
      const v = (to[1] - from[1]) / (to[0] - from[0])
      return { x: from[1] + v * (time - from[0]), v, f }
    }
    from = to
  }
  return { x: from[1], v: 0, f }
}
