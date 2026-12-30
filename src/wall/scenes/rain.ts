import { blinkOf, goatActor, HANG, person, stride, type Pair } from './cast'
import { between, hop, mod, scatter, SMALL, track, type Stage } from './dots'
import { CANOPY } from './props'

const STARTLED: Pair = [
  [-2, 4],
  [2, 4],
]

/** Two under one umbrella and a goat with none. It stops to shake itself dry, over them. */
export function rain(s: Stage) {
  const { t } = s
  const pair = track(t, [0, -26], [5.5, 38], [9.6, 38], [17.5, 142])
  const middle = Math.round(pair.x) + 5
  for (let x = -8; x < 132; x++)
    for (const k of [0, 1]) {
      const y = mod(scatter(x + k * 71) * 40 - t * 24, 36)
      const column = x + Math.round(y * 0.25)
      if (Math.abs(column - middle) > 10 || y >= 26) s.put(column, y, SMALL, 'quiet')
    }

  const goat = track(t, [0, -64], [6, 0], [10.6, 0], [17.8, 132])
  if (between(t, 6.8, 8.6)) {
    goatActor(s, { ...goat, x: goat.x + (Math.floor(t * 16) % 2) })
    for (let k = 0; k < 14; k++) {
      const angle = (k / 14) * Math.PI * 2
      const far = mod(t * 2.2 + k * 0.37, 1) * 13
      s.put(goat.x + 10 + Math.cos(angle) * far, 9 + Math.sin(angle) * far * 0.8, SMALL, 'ink')
    }
  } else goatActor(s, goat)

  /* They turn to look at the goat, and Jaye changes hands to keep the umbrella over them both. */
  const looking = between(t, 6.5, 9.4)
  const face = looking ? -1 : 1
  const step = pair.v === 0 ? { arms: HANG, bob: 0 } : stride(pair.x, false)
  person(s, 'meldee', pair.x + 10, {
    ...step,
    face,
    blink: blinkOf(s, 'meldee'),
    lift: hop(t, 7.2, 0.4, 3),
    arms: looking ? STARTLED : step.arms,
  })
  person(s, 'jaye', pair.x, {
    ...step,
    face,
    blink: blinkOf(s, 'jaye'),
    arms: looking ? [[-2, 2], HANG[1]] : [HANG[0], [2, 2]],
  })
  for (let y = 16 + step.bob; y < 25 + step.bob; y++) s.put(middle, y, SMALL, 'ink')
  s.sprite(CANOPY, middle - 10, 29 + step.bob, 'ink')
}
