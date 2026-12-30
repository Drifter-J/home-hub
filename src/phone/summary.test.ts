import { describe, expect, it } from 'vitest'
import { calendarSummary, homeSummary, todosSummary } from './summary'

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
  it('counts what to buy, what to do and what is due', () =>
    expect(todosSummary(5, 3, 1)).toBe('5 to buy · 3 to do · 1 due today'))
  it('leaves out what there is none of', () => {
    expect(todosSummary(0, 2, 0)).toBe('2 to do')
    expect(todosSummary(4, 0, 0)).toBe('4 to buy')
  })
  it('says so when every list is finished', () => expect(todosSummary(0, 0, 0)).toBe('Nothing to do or buy'))
})
