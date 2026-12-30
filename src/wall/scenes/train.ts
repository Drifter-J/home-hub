import { blinkOf, goat, HANG, person } from './cast'
import { between, BIG, hop, mod, SMALL, span, type Stage } from './dots'

const TRAIN_LENGTH = 154
/** One window and the wall beside it. The three of them stand this far apart, so each is at a window. */
const BAY = 14

/** Jaye checks the time, Meldee taps a foot. The train pulls in and all three ride away at the windows. */
export function train(s: Stage) {
  const { t } = s
  const arrived = 1 - (1 - span(t, 3, 8)) ** 3
  const left = span(t, 11, 15.5) ** 3
  const front = Math.round(130 - 145 * arrived - 170 * left)
  /* Until it leaves they stand on the platform. Then they go with it. */
  const ride = Math.round(-170 * left)

  for (let y = 0; y < 21; y++) s.put(112, y, SMALL, 'quiet')
  for (let x = 107; x <= 117; x++)
    for (let y = 21; y <= 25; y++) if (x === 107 || x === 117 || y === 21 || y === 25) s.put(x, y, BIG, 'quiet')

  goat(s, 62 + ride, { blink: s.blinks(0, 3.1), lift: hop(t, 8.3, 0.45, 3) })
  const tap = t < 3 && Math.floor(t * 4) % 2 === 0 ? 1 : 0
  person(s, 'meldee', 48 + ride, {
    blink: blinkOf(s, 'meldee'),
    legs: [
      [0, 0],
      [tap, tap],
    ],
    lift: hop(t, 9, 0.45, 3),
  })
  const watch = between(t, 1, 2.6)
  person(s, 'jaye', 34 + ride, {
    blink: blinkOf(s, 'jaye'),
    arms: watch ? [HANG[0], [-1, -1]] : HANG,
    nod: watch ? -1 : 0,
    lift: hop(t, 9.6, 0.45, 3),
  })

  for (let x = Math.max(-2, front); x < Math.min(130, front + TRAIN_LENGTH); x++) {
    const along = mod(x - front, BAY)
    const glass = along >= 2 && along <= 12
    for (let y = 2; y <= 27; y++) {
      if (glass && y >= 13 && y <= 24) continue
      if (y === 3 || y === 27) s.put(x, y, BIG, 'ink')
      else if (y === 10) s.put(x, y, BIG, 'goat')
      else s.put(x, y, SMALL, 'ink')
    }
    /* The train is in front of everyone, so their feet don't show between its wheels. */
    for (const y of [0, 1]) {
      if (mod(x - front, 28) < 9 && mod(x - front, 3) !== 0) s.put(x, y, BIG, 'ink')
      else s.clear(x, y)
    }
  }
}
