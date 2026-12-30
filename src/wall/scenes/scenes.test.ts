import { describe, expect, it } from 'vitest'
import type { Hour } from '@/shared/live/weather'
import type { Dot, Ink } from './dots'
import { nextScene, outside, scenesAreOn } from './pick'
import { lineUp, play, SCENES, type SceneName } from './shows'

const NAMES = Object.keys(SCENES) as SceneName[]
const FRAME = 1 / 24
/** Every frame of a scene, as the wall would draw them. */
function* frames(name: SceneName): Generator<[seconds: number, dots: Dot[]]> {
  for (let t = 0; t < SCENES[name].seconds; t += FRAME) yield [t, play(name, t)]
}
const ofInk = (dots: Dot[], ink: Ink) => dots.filter((dot) => dot[3] === ink)
/** Only what is on the strip, which is 128 columns wide. */
const onShow = (dots: Dot[]) => dots.filter(([column]) => column >= 0 && column < 128)
const columns = (dots: Dot[]) => dots.map(([column]) => column)
const rows = (dots: Dot[]) => dots.map(([, row]) => row)

describe('every scene', () => {
  it.each(NAMES)('%s has all three of them in it, and fits the strip', (name) => {
    const seen = new Set<Ink>()
    let tallest = 0
    for (const [, dots] of frames(name))
      for (const [, row, , ink] of onShow(dots)) {
        seen.add(ink)
        if (ink === 'meldee' || ink === 'jaye') tallest = Math.max(tallest, row)
      }
    expect([...seen]).toEqual(expect.arrayContaining(['meldee', 'jaye', 'goat']))
    /* The strip is 160 pixels of 4.6: 33 rows above the ground line. Rain, sparks and music may leave it; people may not. */
    expect(tallest).toBeLessThan(33)
  })

  it.each(NAMES)('%s keeps every dot in its own cell', (name) => {
    const dots = play(name, SCENES[name].seconds / 2)
    expect(new Set(dots.map(([column, row]) => `${column},${row}`)).size).toBe(dots.length)
  })
})

describe('the stories', () => {
  it('cooking: the goat leaves with the top carrot', () => {
    const topCarrot = (t: number) =>
      ofInk(play('cooking', t), 'goat').some(([column, row]) => column === 56 && row === 11)
    expect(topCarrot(9)).toBe(true)
    expect(topCarrot(11)).toBe(false)
    /* It is carried off to the right, ahead of the goat's nose. */
    expect(Math.max(...columns(ofInk(play('cooking', 11), 'goat')))).toBeGreaterThan(90)
  })

  it('running: the goat starts behind and gets ahead', () => {
    const lead = (t: number) =>
      Math.max(...columns(ofInk(play('running', t), 'goat'))) - Math.max(...columns(ofInk(play('running', t), 'jaye')))
    expect(lead(2)).toBeLessThan(0)
    expect(lead(4)).toBeGreaterThan(0)
  })

  it('walking the goat: it stands its ground, then pulls Jaye along behind it', () => {
    const goatAt = (t: number) => Math.min(...columns(ofInk(play('walk', t), 'goat')))
    expect(goatAt(10)).toBe(goatAt(13))
    const dots = play('walk', 15.5)
    expect(Math.max(...columns(ofInk(dots, 'jaye')))).toBeLessThan(Math.max(...columns(ofInk(dots, 'goat'))))
    expect(Math.max(...columns(ofInk(dots, 'jaye')))).toBeGreaterThan(60)
  })

  it('rain: none falls under the umbrella', () => {
    /* At 7 seconds they stand at columns 38 and 48, and the umbrella's middle is at 43. */
    const under = ofInk(play('rain', 7), 'quiet').filter(([column, row]) => Math.abs(column - 43) <= 10 && row < 26)
    expect(under).toEqual([])
    expect(ofInk(play('rain', 7), 'quiet').length).toBeGreaterThan(100)
  })

  it('the train: it takes all three away and leaves the platform empty', () => {
    const waiting = onShow(play('train', 2))
    expect(ofInk(waiting, 'meldee').length).toBeGreaterThan(0)
    const gone = onShow(play('train', 16))
    expect([...ofInk(gone, 'meldee'), ...ofInk(gone, 'jaye'), ...ofInk(gone, 'goat')]).toEqual([])
  })

  it('the train: nobody’s feet show under it', () => {
    const stopped = play('train', 9.5).filter(([, row]) => row < 2)
    expect(stopped.every(([, , , ink]) => ink === 'ink')).toBe(true)
  })

  it('dancing: the two swap sides and come back', () => {
    const meldeeIsLeft = (t: number) =>
      Math.min(...columns(ofInk(play('dancing', t), 'meldee'))) <
      Math.min(...columns(ofInk(play('dancing', t), 'jaye')))
    expect(meldeeIsLeft(1)).toBe(true)
    expect(meldeeIsLeft(5.2)).toBe(false)
    expect(meldeeIsLeft(6.2)).toBe(true)
  })

  it('a quiet night: the goat lies down, lower than it stands', () => {
    const standing = Math.max(...rows(ofInk(lineUp(), 'goat')))
    const moonless = ofInk(play('night', 1), 'goat').filter(([column]) => column < 105)
    expect(Math.max(...rows(moonless))).toBe(standing - 5)
  })

  it('high five: they leave the ground together', () => {
    const feet = (t: number, who: Ink) => Math.min(...rows(ofInk(play('five', t), who)))
    expect([feet(3.8, 'meldee'), feet(3.8, 'jaye')]).toEqual([7, 7])
    expect([feet(5, 'meldee'), feet(5, 'jaye')]).toEqual([0, 0])
  })

  it('standing still: the three are in a row on the ground', () => {
    const dots = lineUp()
    for (const ink of ['meldee', 'jaye', 'goat'] as const) expect(Math.min(...rows(ofInk(dots, ink)))).toBe(0)
    expect(Math.max(...columns(ofInk(dots, 'meldee')))).toBeLessThan(Math.min(...columns(ofInk(dots, 'jaye'))))
  })
})

describe('when the scenes play', () => {
  it('only in 2027', () =>
    expect(
      [new Date(2026, 11, 31, 23, 59), new Date(2027, 0, 1), new Date(2027, 11, 31), new Date(2028, 0, 1)].map(
        scenesAreOn,
      ),
    ).toEqual([false, true, true, false]))
})

describe('what it is like outside', () => {
  const now = new Date(2027, 0, 14, 10, 20)
  const hour = (code: number, isDay: boolean, time = '2027-01-14T10:00'): Hour => ({
    time,
    degrees: 8,
    feelsLike: 6,
    rainChance: 50,
    code,
    isDay,
  })
  const live = (hours: Hour[] | null, at = now.getTime()) => ({ value: hours, at, failed: false })

  it.each([
    ['drizzle', 51, true],
    ['heavy rain', 65, true],
    ['a storm', 95, true],
    ['snow', 73, false],
    ['cloud', 3, false],
    ['a clear sky', 0, false],
  ])('%s is raining: %s', (_, code, raining) => expect(outside(live([hour(code, true)]), now).raining).toBe(raining))

  it('is dark when the forecast says the sun is down', () => {
    expect(outside(live([hour(0, false)]), now)).toEqual({ raining: false, night: true })
    expect(outside(live([hour(61, false)]), now)).toEqual({ raining: true, night: true })
  })

  it('goes by this hour, not the ones around it', () =>
    expect(
      outside(live([hour(65, false, '2027-01-14T09:00'), hour(0, true), hour(65, false, '2027-01-14T11:00')]), now),
    ).toEqual({
      raining: false,
      night: false,
    }))

  it('is a dry day when there is no forecast, or only an old one', () => {
    const dry = { raining: false, night: false }
    expect(outside(live(null), now)).toEqual(dry)
    expect(outside(live([hour(65, false, '2027-01-14T09:00')]), now)).toEqual(dry)
    expect(outside(live([hour(65, false)], now.getTime() - 4 * 3_600_000), now)).toEqual(dry)
  })
})

describe('which scene is next', () => {
  const dry = { raining: false, night: false }
  /** Every scene that can follow `last`, by trying every answer the dice could give. */
  const after = (last: SceneName | null, weather = dry) =>
    [...new Set(Array.from({ length: 60 }, (_, i) => nextScene(last, weather, () => i / 60)))].toSorted()

  it('is any of the six on a dry day, and never rain or the night', () =>
    expect(after(null)).toEqual(['cooking', 'dancing', 'five', 'running', 'train', 'walk']))

  it('is never the same one twice running', () =>
    expect(after('train')).toEqual(['cooking', 'dancing', 'five', 'running', 'walk']))

  it('is the rain when it rains, then one of the six, then the rain again', () => {
    const wet = { raining: true, night: false }
    expect(after(null, wet)).toEqual(['rain'])
    expect(after('rain', wet)).toEqual(['cooking', 'dancing', 'five', 'running', 'train', 'walk'])
    expect(after('dancing', wet)).toEqual(['rain'])
  })

  it('is the quiet night after dark, in the same turns', () => {
    const dusk = { raining: false, night: true }
    expect(after('walk', dusk)).toEqual(['night'])
    expect(after('night', dusk)).not.toContain('night')
  })

  it('is either of the two on a wet night', () =>
    expect(after('five', { raining: true, night: true })).toEqual(['night', 'rain']))

  it('stops the rain scene once it is dry again', () => expect(after('rain')).not.toContain('rain'))

  it('rolls its own dice', () => expect(Object.keys(SCENES)).toContain(nextScene(null, dry)))
})
