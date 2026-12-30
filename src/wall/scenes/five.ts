import { actor, goatActor, HANG, type Pair, type Pose } from './cast'
import { between, hop, track, type Stage } from './dots'
import { burst } from './props'

const HIGH_FIVE: Pair = [
  [-1, -5],
  [3, 6],
]
const TUCKED: Pair = [
  [-1, 1],
  [1, 2],
]

/** They run in from either side, jump and meet in the middle. The goat wants one too. */
export function five(s: Stage) {
  const { t } = s
  goatActor(s, track(t, [4.4, -24], [7, 28]), { lift: hop(t, 7.2, 0.4, 4) + hop(t, 7.7, 0.4, 4) + hop(t, 8.2, 0.4, 3) })

  const jump = hop(t, 3.4, 0.8, 6)
  const slapping = between(t, 3.4, 4.6)
  const patting = between(t, 7.6, 9.2)
  /* Once they have met, each stands as the scene says. Until then they just run. */
  const met = (arms: Pair): Pose => (t < 3.4 ? {} : { lift: jump, arms, legs: jump > 1 ? TUCKED : undefined })
  const meldee = track(t, [0, 134], [3.4, 69])
  actor(
    s,
    'meldee',
    meldee,
    met(
      slapping
        ? HIGH_FIVE
        : patting
          ? [
              [-2, 5],
              [2, 5],
            ]
          : HANG,
    ),
  )
  const jaye = track(t, [0, -6], [3.4, 57])
  actor(s, 'jaye', t > 6.6 ? { ...jaye, f: -1 } : jaye, met(slapping ? HIGH_FIVE : patting ? [HANG[0], [3, 1]] : HANG))
  burst(s, 63, 26, 3.8)
  burst(s, 48, 20, 7.9)
}
