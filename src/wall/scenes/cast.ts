import type { Person } from '@/shared/people'
import { BIG, mod, SMALL, type Place, type Stage } from './dots'

/* The approved Year of the Goat character. # is a big dot, + a small one, o an eye. */
const GOAT = [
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
const GOAT_LEGS = [
  { x: 2, near: true, phase: 0 },
  { x: 5, near: false, phase: 2 },
  { x: 10, near: false, phase: 0 },
  { x: 13, near: true, phase: 2 },
]
const TAIL: [number, number][] = [
  [0, 6],
  [0, 7],
  [1, 8],
]
export const GOAT_WIDTH = 21

interface GoatPose {
  face?: 1 | -1
  /** 0 to 3 while walking, null while standing. */
  step?: number | null
  blink?: boolean
  /** Rows off the ground, in a jump. */
  lift?: number
  /** Lying down, with its legs folded away. */
  lie?: boolean
}

/** `x` is its left column, whichever way it faces. */
export function goat(s: Stage, x: number, pose: GoatPose) {
  const { face = 1, step = null, blink = false, lift = 0, lie = false } = pose
  const left = Math.round(x)
  const up = Math.round(lift)
  const bob = step !== null && step % 2 === 1 ? 1 : 0
  const base = (lie ? 14 : 19) + up + bob
  const column = (gx: number) => left + (face > 0 ? gx : GOAT_WIDTH - 1 - gx)
  for (const [y, row] of GOAT.entries())
    for (const [gx, mark] of [...row].entries()) {
      if (mark === '.' || (mark === 'o' && !blink)) continue
      s.put(column(gx), base - y, mark === '#' ? BIG : SMALL, 'goat')
    }
  for (const [gx, y] of TAIL) s.put(column(gx), base - y, BIG, 'goat')
  if (lie) return
  for (const leg of GOAT_LEGS) {
    const phase = step === null ? 1 : (step + leg.phase) % 4
    const swing = phase === 0 ? 1 : phase === 2 ? -1 : 0
    const lifted = step !== null && phase === 3 ? 1 : 0
    for (let y = 15 - bob; y < 20 - lifted; y++)
      for (const k of [0, 1])
        s.put(column(leg.x + k + (y > 16 ? swing : 0)), 19 - y + up, leg.near ? BIG : SMALL, 'goat')
  }
}

/* The people, facing right: # is hair and body, + the face, o an eye. Each row ends four columns in front of the middle. */
const HEAD: Record<Person, string[]> = {
  /* A ponytail, tied at the back. */
  meldee: [
    '......####..',
    '.....######.',
    '.##.########',
    '###+###+++++',
    '##..##++o+o+',
    '##..##++++++',
    '.#...#+++++.',
    '.+....++++..',
  ],
  /* Long hair in an S curl: out at the shoulder, in at the back, and out again at the ends. */
  jaye: [
    '......#####..',
    '.....#######.',
    '....#########',
    '....####+++++',
    '...####++o+o+',
    '..#####++++++',
    '.####+#+++++.',
    '.####...++++.',
    '..####.......',
    '....###......',
    '.....##......',
    '....###......',
    '...###.......',
    '..####.......',
    '.##+.........',
  ],
}

/** Where a hand is from its shoulder, or a foot from its place under the hip: columns forward, rows up. */
export type Reach = [forward: number, up: number]
/** The back one, then the front one. */
export type Pair = [Reach, Reach]
export const HANG: Pair = [
  [0, -5],
  [0, -5],
]
const STAND: Pair = [
  [0, 0],
  [0, 0],
]

export interface Pose {
  face?: 1 | -1
  legs?: Pair | undefined
  arms?: Pair
  /** Rows off the ground, in a jump. */
  lift?: number
  /** The body's rise and fall in a step. */
  bob?: number
  /** Columns the shoulders and head are ahead of the hips. */
  lean?: number
  /** Rows the head is raised (or, below zero, lowered). */
  nod?: number
  blink?: boolean
  /** On a bench, so only the lower legs show. */
  sit?: boolean
}

/** `x` is the middle column. */
export function person(s: Stage, who: Person, x: number, pose: Pose) {
  const { face = 1, legs = STAND, arms = HANG, lift = 0, bob = 0, lean = 0, nod = 0, blink = false, sit = false } = pose
  const middle = Math.round(x)
  const up = Math.round(lift)
  const body = up + bob - (sit ? 4 : 0)
  const put = (dx: number, dy: number, radius: number) => s.put(middle + face * Math.round(dx), dy, radius, who)
  const limb = (x0: number, y0: number, [dx, dy]: Reach, radius: number) => {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
    for (let i = 0; i <= steps; i++) put(x0 + (dx * i) / steps, y0 + (dy * i) / steps, radius)
  }
  for (const k of [0, 1]) {
    limb(-2 + k, 7 + body, [legs[0][0], up + legs[0][1] - 7 - body], BIG)
    limb(1 + k, 7 + body, [legs[1][0], up + legs[1][1] - 7 - body], SMALL)
  }
  for (let dy = 8; dy <= 15; dy++) for (let dx = -2; dx <= 2; dx++) put(dx + (dy > 11 ? lean : 0), dy + body, BIG)
  limb(-3 + lean, 14 + body, arms[0], BIG)
  limb(3 + lean, 14 + body, arms[1], BIG)
  for (const [i, row] of HEAD[who].entries())
    for (const [k, mark] of [...row].entries()) {
      if (mark === '.') continue
      put(k - (row.length - 5) + lean, 23 + body - i + nod, mark === '#' || (mark === 'o' && !blink) ? BIG : SMALL)
    }
}

/** The legs and arms of a step, from how far along the ground the person is. */
export function stride(x: number, running: boolean): Required<Pick<Pose, 'legs' | 'arms' | 'lean' | 'bob'>> {
  const turn = x * ((2 * Math.PI) / (running ? 14 : 8))
  const s = Math.sin(turn)
  const k = Math.cos(turn)
  const bob = Math.abs(s) < 0.5 ? 1 : 0
  if (running)
    return {
      legs: [
        [4 * s, Math.max(0, k) * 3],
        [-4 * s, Math.max(0, -k) * 3],
      ],
      arms: [
        [-3 * s - 1, -3],
        [3 * s + 1, -3],
      ],
      lean: 1,
      bob,
    }
  return {
    legs: [
      [2 * s, Math.max(0, k)],
      [-2 * s, Math.max(0, -k)],
    ],
    arms: [
      [-1.6 * s, -5],
      [1.6 * s, -5],
    ],
    lean: 0,
    bob,
  }
}

/** Faster than this, in columns a second, is a run. */
const RUN = 14
const BLINK: Record<Person, [offset: number, every: number]> = { meldee: [1, 3.7], jaye: [2.2, 4.3] }
export const blinkOf = (s: Stage, who: Person) => s.blinks(...BLINK[who])

function dust(s: Stage, x: number, f: number) {
  for (let k = 0; k < 3; k++) if (Math.floor(s.t * 12 + k) % 3 !== 0) s.put(x - f * (5 + k * 2), k % 2, SMALL, 'quiet')
}

/** A person at a place on a track: walking or running while it moves, standing otherwise. `pose` overrides any of it. */
export function actor(s: Stage, who: Person, at: Place, pose: Pose = {}) {
  const running = Math.abs(at.v) > RUN
  if (running) dust(s, at.x, at.f)
  person(s, who, at.x, { face: at.f, blink: blinkOf(s, who), ...(at.v === 0 ? {} : stride(at.x, running)), ...pose })
}

export function goatActor(s: Stage, at: Place, pose: { lift?: number } = {}) {
  if (Math.abs(at.v) > RUN) dust(s, at.x + (at.f > 0 ? 0 : GOAT_WIDTH), at.f)
  const still = at.v === 0
  goat(s, at.x, {
    face: at.f,
    step: still ? null : mod(Math.round(at.x), 4),
    blink: still && s.blinks(0, 3.1),
    ...pose,
  })
}
