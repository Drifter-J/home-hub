import { describe, expect, it } from 'vitest'
import { homeSummary } from './summary'

describe('the line under Home’s title', () => {
  it('says so when nothing is left', () =>
    expect(homeSummary('Sunday', 0, 0)).toBe('Sunday · no plans left · nothing due'))
  it('doesn’t write “1 plans” or “1 to-dos”', () =>
    expect(homeSummary('Monday', 1, 1)).toBe('Monday · 1 plan left · 1 to-do due'))
})
