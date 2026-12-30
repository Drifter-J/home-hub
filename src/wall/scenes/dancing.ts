import type { Person } from '@/shared/people'
import { goat, person } from './cast'
import { hop, mod, span, type Stage } from './dots'
import { NOTE } from './props'

/** The two of them dance and swap sides. The goat hops on the beat. */
export function dancing(s: Stage) {
  const { t } = s
  const beat = t * 2
  for (const [k, x] of [30, 62, 104].entries())
    s.sprite(NOTE, x + Math.round(Math.sin(t * 1.5 + k * 2) * 2), 22 + mod(t * 3 + k * 4, 11), 'quiet')
  goat(s, 84, { face: -1, lift: Math.abs(Math.sin(Math.PI * beat)) * 3, blink: s.blinks(0, 3.1) })

  /* They change places over two beats, and go back on the last beat of twelve. */
  const swapped = span(mod(beat, 12), 8, 10) - span(mod(beat, 12), 11, 12)
  const spinning = mod(beat, 4) > 3.25
  const dancer = (who: Person, from: number, to: number, offset: number) => {
    const x = from + (to - from) * swapped
    const high = Math.floor(beat + offset) % 2 === 0
    const towardsTheOther = from + to - x > x ? 1 : -1
    person(s, who, x, {
      face: spinning ? (Math.floor(beat * 8) % 2 === 0 ? -1 : 1) : towardsTheOther,
      blink: s.blinks(offset, 3.9),
      bob: mod(beat, 1) < 0.5 ? 1 : 0,
      lift: hop(mod(beat, 8), 7, 1, 4),
      arms: spinning
        ? [
            [-2, 5],
            [2, 5],
          ]
        : [
            [-2, high ? 4 : -3],
            [2, high ? -3 : 4],
          ],
      legs: [
        [high ? -1 : 0, 0],
        [high ? 0 : 1, 0],
      ],
    })
  }
  dancer('meldee', 50, 66, 0)
  dancer('jaye', 66, 50, 1)
}
