import { BIG, mod, SMALL, type Stage } from './dots'

export const NOTE = ['.##', '.#+', '.#.', '##.', '##.']
export const ZED = ['##+', '.#.', '+##']
export const SMALL_ZED = ['#+', '+#']
export const MOON = ['..###.', '.##...', '##....', '##....', '##....', '.##...', '..###.']
export const CANOPY = [
  '.......#######.......',
  '....#############....',
  '..#################..',
  '.###################.',
  '#####################',
]
export const POT = ['#.....#', '#######', '#######', '.#####.']

/** An exclamation mark over someone's head. */
export function bang(s: Stage, x: number, y: number) {
  for (const k of [0, 2, 3, 4]) s.put(x, y + k, BIG, 'ink')
}

export function steam(s: Stage, x: number, y: number, wide: number) {
  for (let k = 0; k < 4; k++) {
    const rise = mod(s.t * 4 + k * 2.6, 9)
    s.put(x + Math.sin(s.t * 2 + k * 1.7) * wide, y + rise, rise > 6 ? SMALL * 0.7 : SMALL, 'quiet')
  }
}

/** Lying down, with its leaves to the left. */
export function carrot(s: Stage, x: number, y: number) {
  s.put(x - 1, y, SMALL, 'quiet')
  s.put(x, y, BIG, 'goat')
  s.put(x + 1, y, BIG, 'goat')
  s.put(x + 2, y, SMALL, 'goat')
}

/** A ring of dots flying outwards from `start` for most of a second. */
export function burst(s: Stage, x: number, y: number, start: number) {
  const age = s.t - start
  if (age < 0 || age > 0.8) return
  for (let k = 0; k < 12; k++) {
    const angle = (k / 12) * Math.PI * 2
    s.put(x + Math.cos(angle) * age * 16, y + Math.sin(angle) * age * 11, age > 0.5 ? SMALL : BIG, 'goat')
  }
}
