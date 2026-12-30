import { blinkOf, GOAT_WIDTH, goatActor, HANG, person, type Reach } from './cast'
import { between, BIG, hop, SMALL, track, type Stage } from './dots'
import { bang, carrot, POT, steam } from './props'

/** Jaye stirs the pot, Meldee chops. The goat creeps in behind her, takes a carrot and runs. */
export function cooking(s: Stage) {
  const { t } = s
  const goat = track(t, [1.5, 130], [9, 61], [10, 61], [12.6, 134])
  const caught = between(t, 10, 13)
  goatActor(s, goat)
  if (t >= 10) carrot(s, goat.x + GOAT_WIDTH + 1, 12)

  for (let x = 40; x <= 74; x++) s.put(x, 9, BIG, 'ink')
  for (let y = 0; y < 9; y++) for (const x of [41, 73]) s.put(x, y, SMALL, 'ink')
  s.sprite(POT, 42, 13, 'ink')
  steam(s, 45, 15, 1.5)
  carrot(s, 54, 10)
  carrot(s, 59, 10)
  if (t < 9.6) carrot(s, 56, 11)
  for (let x = 65; x <= 71; x++) s.put(x, 10, BIG, 'quiet')
  for (const x of [66, 67, 69]) s.put(x, 11, SMALL, 'goat')

  const stir: Reach = caught ? [4, -1] : [6 + Math.cos(t * 5) * 1.5, 2 + Math.sin(t * 5)]
  person(s, 'jaye', 35, { blink: blinkOf(s, 'jaye'), arms: [HANG[0], stir], nod: caught ? 1 : 0 })
  if (!caught) s.line(38 + stir[0], 14 + stir[1], 38 + stir[0], 13, SMALL, 'quiet')

  if (caught) {
    const jump = hop(t, 10, 0.4, 3)
    person(s, 'meldee', 78, {
      face: t > 10.3 ? 1 : -1,
      arms: [
        [-2, 5],
        [2, 5],
      ],
      lift: jump,
    })
    bang(s, 78, 25 + Math.round(jump))
    return
  }
  const knife: Reach = [3, Math.floor(t * 6) % 2 === 0 ? 1 : -2]
  person(s, 'meldee', 78, { face: -1, blink: blinkOf(s, 'meldee'), arms: [HANG[0], knife] })
  s.line(72, 13 + knife[1], 72, 11 + knife[1], SMALL, 'ink')
}
