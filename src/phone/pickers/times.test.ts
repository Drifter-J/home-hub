import { describe, expect, it } from 'vitest'
import {
  hourChoices,
  lengthText,
  minuteChoices,
  nearestChoice,
  stepChoice,
  withHour,
  withMinute,
  withStart,
  type Choice,
} from './times'

const labels = (choices: Choice[]) => choices.map((choice) => choice.label)
const pickable = (choices: Choice[]) => choices.filter((choice) => !choice.off).map((choice) => choice.label)
const chosen = (choices: Choice[]) => choices.find((choice) => choice.chosen)?.label

describe('how long a plan is', () => {
  it.each([
    [5, '5 min'],
    [45, '45 min'],
    [60, '1 hr'],
    [90, '1.5 hr'],
    [120, '2 hr'],
    [75, '1 hr 15 min'],
    [145, '2 hr 25 min'],
    [150, '2.5 hr'],
  ])('%i minutes reads "%s"', (minutes, text) => expect(lengthText(minutes)).toBe(text))
})

describe('the columns of one time', () => {
  it('offers every hour and every five minutes, with the time chosen', () => {
    const hours = hourChoices(15 * 60 + 20)
    const minutes = minuteChoices(15 * 60 + 20)
    expect(labels(hours)).toHaveLength(24)
    expect(labels(minutes)).toEqual(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'])
    expect([chosen(hours), chosen(minutes)]).toEqual(['15', '20'])
    expect(pickable(hours)).toHaveLength(24)
  })

  it('shows a minute that isn’t on a five in its place, and drops it once another is chosen', () => {
    const minutes = minuteChoices(9 * 60 + 12)
    expect(labels(minutes).slice(2, 5)).toEqual(['10', '12', '15'])
    expect(chosen(minutes)).toBe('12')
    expect(labels(minuteChoices(withMinute(9 * 60 + 12, 15)))).not.toContain('12')
  })

  it('keeps the minutes when the hour changes, and the hour when the minutes change', () => {
    expect(withHour(9 * 60 + 12, 17)).toBe(17 * 60 + 12)
    expect(withMinute(9 * 60 + 12, 40)).toBe(9 * 60 + 40)
  })
})

describe('an end, which has to come after its start', () => {
  const start = 19 * 60 + 30

  it('greys out the hours and minutes at or before the start', () => {
    expect(pickable(hourChoices(20 * 60, start))).toEqual(['00', '19', '20', '21', '22', '23'])
    expect(pickable(minuteChoices(19 * 60 + 45, start))).toEqual(['35', '40', '45', '50', '55'])
  })

  it('moves to the first time after the start when the hour is the start’s and the minutes would be too early', () => {
    expect(withHour(21 * 60 + 15, 19, start)).toBe(19 * 60 + 35)
  })

  it('leaves the end alone when the hour or minute asked for is too early', () => {
    expect(withHour(21 * 60, 18, start)).toBe(21 * 60)
    expect(withMinute(19 * 60 + 45, 30, start)).toBe(19 * 60 + 45)
  })

  it('has no hour to offer that only holds times before a start late in it', () => {
    expect(pickable(hourChoices(23 * 60, 22 * 60 + 57))).toEqual(['00', '23'])
  })

  it('takes 00:00 as midnight at the end of the day', () => {
    expect(withHour(21 * 60 + 15, 0, start)).toBe(1440)
    expect(chosen(hourChoices(1440, start))).toBe('00')
    expect(pickable(minuteChoices(1440, start))).toEqual(['00'])
    expect(withMinute(1440, 5, start)).toBe(1440)
  })

  it('has no midnight after a start of 00:00, when every later time that day is still to come', () => {
    expect(withHour(60, 0, 0)).toBe(5)
    expect(pickable(minuteChoices(5, 0))).not.toContain('00')
  })
})

describe('an end at midnight, when the start is moved to 00:00', () => {
  it('is still midnight when the hour or minute it has is picked again', () => {
    expect(withHour(1440, 0, 0)).toBe(1440)
    expect(withMinute(1440, 0, 0)).toBe(1440)
    expect(pickable(minuteChoices(1440, 0))).toContain('00')
  })
})

describe('a new start', () => {
  const range = { start: 10 * 60, end: 12 * 60 + 30, endChosen: false }

  it('puts the end at midnight when an hour later would be past it', () => {
    expect(withStart(range, 23 * 60)).toEqual({ start: 23 * 60, end: 1440, endChosen: false })
    expect(withStart(range, 23 * 60 + 55)).toEqual({ start: 23 * 60 + 55, end: 1440, endChosen: false })
  })

  it('leaves the end alone when it is the start it already has', () => {
    expect(withStart(range, 10 * 60)).toEqual(range)
  })
})

describe('where a column comes to rest', () => {
  const end = minuteChoices(19 * 60 + 45, 19 * 60 + 30)

  it('takes the value in the middle when it can be picked', () => {
    expect(nearestChoice(end, 10)).toEqual({ row: 10, value: 50 })
  })

  it('takes the nearest that can be picked when the middle one can’t', () => {
    expect(nearestChoice(end, 2)).toEqual({ row: 7, value: 35 })
  })

  it('goes back to an end that is already too early, when nothing else can be picked', () => {
    expect(nearestChoice(minuteChoices(18 * 60, 19 * 60 + 30), 9)).toEqual({ row: 0, value: 0 })
  })
})

describe('the arrow keys', () => {
  it('step to the next value', () => {
    expect(stepChoice(hourChoices(9 * 60), 1)).toBe(10)
    expect(stepChoice(hourChoices(9 * 60), -1)).toBe(8)
  })

  it('stop at the ends of a column', () => {
    expect(stepChoice(hourChoices(23 * 60), 1)).toBe(23)
    expect(stepChoice(hourChoices(30), -1)).toBe(0)
  })

  it('skip what can’t be picked', () => {
    expect(stepChoice(hourChoices(19 * 60 + 45, 19 * 60 + 30), -1)).toBe(0)
  })
})
