import { actor, goatActor } from './cast'
import { track, type Stage } from './dots'

/** The two of them run across. The goat overtakes, turns round, and they chase it back. */
export function running(s: Stage) {
  const { t } = s
  goatActor(s, track(t, [1.6, -24], [4.6, 134], [6.6, 134], [10.2, -28]))
  actor(s, 'meldee', track(t, [0.5, -8], [5.9, 136], [7.5, 136], [12, -8]))
  actor(s, 'jaye', track(t, [0, -8], [5.2, 136], [7.2, 136], [11.6, -8]))
}
