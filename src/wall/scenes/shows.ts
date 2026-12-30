import { blinkOf, goat, person } from './cast'
import { cooking } from './cooking'
import { dancing } from './dancing'
import { Stage, type Dot } from './dots'
import { five } from './five'
import { night } from './night'
import { rain } from './rain'
import { running } from './running'
import { train } from './train'
import { walk } from './walk'

/** Each scene: how long it runs, and what it draws at each moment. Approved in `design/dotted-scenes.html`. */
export const SCENES = {
  cooking: { seconds: 15, draw: cooking },
  running: { seconds: 12.5, draw: running },
  walk: { seconds: 18.5, draw: walk },
  rain: { seconds: 18, draw: rain },
  train: { seconds: 16.5, draw: train },
  dancing: { seconds: 12, draw: dancing },
  night: { seconds: 14, draw: night },
  five: { seconds: 9.5, draw: five },
} satisfies Record<string, { seconds: number; draw: (s: Stage) => void }>
export type SceneName = keyof typeof SCENES

/** The dots of a scene, `seconds` after it began. */
export function play(name: SceneName, seconds: number): Dot[] {
  const stage = new Stage(seconds)
  SCENES[name].draw(stage)
  return stage.dots
}

/** The three of them standing in a row, for someone who asked for less movement. */
export function lineUp(): Dot[] {
  const stage = new Stage(0)
  person(stage, 'meldee', 44, { blink: blinkOf(stage, 'meldee') })
  person(stage, 'jaye', 60, { blink: blinkOf(stage, 'jaye') })
  goat(stage, 72, {})
  return stage.dots
}
