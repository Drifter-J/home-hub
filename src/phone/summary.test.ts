import { describe, expect, it } from 'vitest'
import { calendarSummary, dueSummary, homeSummary, todosSummary } from './summary'

describe('the line under Home’s title', () => {
  it('says so when nothing is left', () =>
    expect(homeSummary('Sunday', 0, 0)).toBe('Sunday · no plans left · nothing due'))
  it('doesn’t write “1 plans” or “1 to-dos”', () =>
    expect(homeSummary('Monday', 1, 1)).toBe('Monday · 1 plan left · 1 to-do due'))
  it('counts the rest', () => expect(homeSummary('Monday', 2, 3)).toBe('Monday · 2 plans left · 3 to-dos due'))
})

describe('the line under the Calendar’s title', () => {
  it('names the day and counts its plans', () =>
    expect(calendarSummary('Tuesday 29 December', 3)).toBe('Tuesday 29 December · 3 plans'))
  it('says so when the day is free', () =>
    expect(calendarSummary('Friday 1 January', 0)).toBe('Friday 1 January · no plans'))
  it('doesn’t write “1 plans”', () => expect(calendarSummary('Monday 4 January', 1)).toBe('Monday 4 January · 1 plan'))
})

describe('the line under To-dos’ title', () => {
  it('counts what is open and what is due', () => expect(todosSummary(3, 1, false)).toBe('3 to do · 1 due today'))
  it('reads the same for one', () => expect(todosSummary(1, 1, false)).toBe('1 to do · 1 due today'))
  it('leaves the date out when nothing is due', () => expect(todosSummary(2, 0, false)).toBe('2 to do'))
  it('says so when the list is finished', () => expect(todosSummary(0, 0, false)).toBe('Nothing to do'))
  it('talks about buying on the shopping list', () => {
    expect(todosSummary(5, 0, true)).toBe('5 to buy')
    expect(todosSummary(0, 0, true)).toBe('Nothing to buy')
  })
  it('counts only what is due on Today', () => {
    expect(dueSummary(2)).toBe('2 due today')
    expect(dueSummary(0)).toBe('Nothing due today')
  })
})
