import { actor, goatActor, HANG, stride, type Pair, type Reach } from './cast'
import { between, clamp, hop, SMALL, track, type Place, type Stage } from './dots'

const BACK: Reach = [-2, -3]
const SHRUG: Pair = [
  [-2, -2],
  [2, -2],
]
const HANDS_UP: Pair = [
  [-2, 5],
  [2, 5],
]

/** Where Jaye is, and the pose that goes with it: strolling, tugging, or being pulled along. */
function jaye(t: number, goat: Place): { at: Place; hand: Reach; pose: Parameters<typeof actor>[3] } {
  if (t > 13.5 && goat.x - 10 > 48) {
    const at: Place = { x: goat.x - 10, v: goat.v, f: 1 }
    return {
      at,
      hand: [at.x + 6, 12],
      pose: {
        arms: [
          [-3, -2],
          [3, -2],
        ],
      },
    }
  }
  if (between(t, 10, 13.5)) {
    const at: Place = { x: 47 + (Math.sin(t * 6) > 0 ? 1 : 0), v: 0, f: -1 }
    return {
      at,
      hand: [at.x - 6, 12],
      pose: {
        lean: -1,
        arms: [HANG[0], [3, -2]],
        legs: [
          [1, 0],
          [-1, 0],
        ],
      },
    }
  }
  const at = track(t, [0, -28], [9, 44], [9.5, 48])
  return { at, hand: [at.x - 5, 11], pose: { arms: [BACK, at.v === 0 ? HANG[1] : stride(at.x, false).arms[1]] } }
}

/** A stroll on a lead, until the goat stops and will not be moved. Then it changes its mind. */
export function walk(s: Stage) {
  const { t } = s
  const goat = track(t, [0, -60], [9, 12], [13.5, 12], [16.6, 144])
  const { at, hand, pose } = jaye(t, goat)

  const collar: Reach = [goat.x + 18, 10]
  const length = hand[0] - collar[0]
  /* The lead hangs loose until the two are 13 columns apart, and is pulled straight once the goat has bolted. */
  const slack = t > 10 ? 0 : clamp((13 - length) / 4) * 3
  const steps = Math.max(2, Math.round(Math.abs(length)))
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    s.put(collar[0] + length * u, collar[1] + (hand[1] - collar[1]) * u - slack * 4 * u * (1 - u), SMALL, 'quiet')
  }
  goatActor(s, goat)

  const meldee = track(t, [0, -16], [9.6, 60.8], [15.2, 60.8], [18, 142])
  if (between(t, 10.2, 15.2))
    actor(
      s,
      'meldee',
      { ...meldee, f: -1 },
      {
        lift: hop(t, 14.4, 0.5, 4),
        arms: between(t, 12, 13.4) ? SHRUG : t >= 14.4 ? HANDS_UP : HANG,
      },
    )
  else actor(s, 'meldee', meldee)
  actor(s, 'jaye', at, pose)
}
