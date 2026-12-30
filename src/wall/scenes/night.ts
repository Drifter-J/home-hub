import type { Person } from '@/shared/people'
import { goat, HANG, person } from './cast'
import { BIG, mod, scatter, SMALL, span, type Stage } from './dots'
import { MOON, SMALL_ZED, steam, ZED } from './props'

/** Tea on a bench under the moon. The goat is asleep. */
export function night(s: Stage) {
  const { t } = s
  for (let k = 0; k < 18; k++)
    if (Math.sin(t * (0.6 + scatter(k) * 1.4) + k) >= -0.6)
      s.put(
        4 + Math.floor(scatter(k + 40) * 120),
        17 + Math.floor(scatter(k + 80) * 15),
        k % 5 === 0 ? BIG : SMALL,
        'quiet',
      )
  s.sprite(MOON, 108, 31, 'goat')
  const fallen = span(t, 9, 9.7)
  if (fallen > 0 && fallen < 1)
    for (let k = 0; k < 5; k++)
      s.put(14 + fallen * 44 - k * 2, 31 - fallen * 9 + k * 0.4, k === 0 ? BIG : SMALL, 'goat')

  for (let x = 36; x <= 66; x++) {
    s.put(x, 4, BIG, 'quiet')
    s.put(x, 10, SMALL, 'quiet')
  }
  for (let y = 0; y < 10; y++) for (const x of [37, 65]) s.put(x, y, SMALL, 'quiet')

  const drinker = (who: Person, x: number, face: 1 | -1, start: number, offset: number) => {
    const sip = span(t, start, start + 0.5) - span(t, start + 1.6, start + 2.1)
    const up = -4 + Math.round(sip * 6)
    person(s, who, x, { face, sit: true, blink: sip > 0.5 || s.blinks(offset, 4.1), arms: [HANG[0], [1, up]] })
    const cup = x + face * 4
    for (const dx of [0, 1]) for (const dy of [0, 1]) s.put(cup + face * dx, 10 + up + dy, BIG, 'ink')
    if (sip === 0) steam(s, cup, 12 + up, 0.8)
  }
  drinker('jaye', 45, 1, 2, 2.2)
  drinker('meldee', 57, -1, 7, 1)

  goat(s, 80, { lie: true, blink: true })
  for (let k = 0; k < 3; k++) {
    const drift = mod(t * 0.35 + k / 3, 1)
    if (drift < 0.85) s.sprite(drift < 0.5 ? ZED : SMALL_ZED, 101 + drift * 9, 15 + drift * 11, 'quiet')
  }
}
