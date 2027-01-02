/** Times are minutes after midnight, as plans and wall times store them. */

const DAY = 24 * 60
/** The picker's minutes go in steps of five. */
const STEPS = Array.from({ length: 12 }, (_, step) => step * 5)
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
/** The lengths offered under "How long", in minutes. */
export const LENGTHS = [30, 60, 90, 120]

/** A start and an end. An end of 1440 is midnight at the end of the day, shown as 00:00. */
export interface TimeRange {
  start: number
  end: number
}

/** When in the day a plan is. The times are kept while it is all day, so switching that off gives them back. */
export interface When extends TimeRange {
  allDay: boolean
}

/** When a plan is. Without one, or with one that has no times, it is all day, and offers 09:00 to 10:00. */
export const whenOf = ({ start, end }: { start?: number; end?: number } = {}): When => ({
  allDay: start === undefined,
  start: start ?? 9 * 60,
  end: end ?? 10 * 60,
})

export const endsAfterStart = ({ allDay, start, end }: When) => allDay || end > start

/** The times as a plan holds them: none when it is all day. */
export const planTimes = ({ allDay, start, end }: When) => (allDay ? {} : { start, end })

/** One value in a column of the time picker. */
export interface Choice {
  value: number
  label: string
  chosen: boolean
  /** It can't be picked: an end at or before the start. */
  off: boolean
}

const two = (value: number) => String(value).padStart(2, '0')
const hourOf = (time: number) => Math.floor(time / 60) % 24
const minuteOf = (time: number) => time % 60

/**
 * The time a clock reading stands for. An end has to come after its start, and a clock can't say 24:00,
 * so 00:00 after a later start is midnight at the end of that day.
 */
function read(hour: number, minute: number, after?: number) {
  const clock = hour * 60 + minute
  return clock === 0 && after !== undefined && after > 0 ? DAY : clock
}

const comesAfter = (time: number, after?: number) => after === undefined || time > after

/** The time in that hour: with the same minutes if they can be kept, or else the first step that comes after `after`. */
function inHour(time: number, hour: number, after?: number): number | undefined {
  const same = read(hour, minuteOf(time), after)
  if (comesAfter(same, after)) return same
  return STEPS.map((minute) => read(hour, minute, after)).find((step) => comesAfter(step, after))
}

/** `time` moved to another hour. Unchanged when nothing in that hour comes after `after`. */
export const withHour = (time: number, hour: number, after?: number) => inHour(time, hour, after) ?? time

/** `time` with other minutes. Unchanged when that would not come after `after`. */
export function withMinute(time: number, minute: number, after?: number) {
  const changed = read(hourOf(time), minute, after)
  return comesAfter(changed, after) ? changed : time
}

/**
 * `range` with another start, and the end an hour after it: midnight when that comes sooner, as a plan can't run past it.
 * Picking the start it already has leaves the end alone.
 */
export const withStart = (range: TimeRange, start: number): TimeRange =>
  start === range.start ? range : { start, end: Math.min(start + 60, DAY) }

export const hourChoices = (time: number, after?: number): Choice[] =>
  HOURS.map((hour) => ({
    value: hour,
    label: two(hour),
    chosen: hour === hourOf(time),
    off: inHour(time, hour, after) === undefined,
  }))

/** Every five minutes, and the minute `time` already has when it isn't one of those, so it is shown and kept. */
export function minuteChoices(time: number, after?: number): Choice[] {
  const now = minuteOf(time)
  const minutes = STEPS.includes(now) ? STEPS : [...STEPS, now].toSorted((a, b) => a - b)
  return minutes.map((minute) => ({
    value: minute,
    label: two(minute),
    chosen: minute === now,
    off: !comesAfter(read(hourOf(time), minute, after), after),
  }))
}

/** Where a column comes to rest: the choice nearest to `row` that can be picked, or the one already chosen. */
export function nearestChoice(choices: Choice[], row: number): { row: number; value: number } {
  let nearest = { row: 0, value: 0 }
  let distance = Infinity
  choices.forEach((choice, index) => {
    const away = Math.abs(index - row)
    if ((choice.chosen || !choice.off) && away < distance) {
      nearest = { row: index, value: choice.value }
      distance = away
    }
  })
  return nearest
}

/** The next value down (`1`) or up (`-1`) the column that can be picked. At the end it stays where it is. */
export function stepChoice(choices: Choice[], by: 1 | -1): number {
  let chosen = 0
  let passed = false
  for (const choice of by === 1 ? choices : choices.toReversed()) {
    if (choice.chosen) {
      chosen = choice.value
      passed = true
    } else if (passed && !choice.off) return choice.value
  }
  return chosen
}

/** "45 min", "1 hr", "1.5 hr", and otherwise "1 hr 15 min". */
export function lengthText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  if (minutes % 30 === 0) return `${minutes / 60} hr`
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
}
