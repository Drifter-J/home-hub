import { describe, expect, it } from 'vitest'
import { dateText, monthDays, nearName, shiftDay, shiftMonth } from './months'

describe('a month drawn in weeks that start on Monday', () => {
  it('puts the 1st under its weekday', () => {
    /* 1 January 2027 is a Friday, 1 February a Monday and 1 August a Sunday. */
    expect(monthDays('2027-01-14').blanks).toBe(4)
    expect(monthDays('2027-02-28').blanks).toBe(0)
    expect(monthDays('2027-08-01').blanks).toBe(6)
  })

  it('has every day of the month, in order', () => {
    const { days } = monthDays('2027-01-14')
    expect(days).toHaveLength(31)
    expect([days[0], days[30]]).toEqual(['2027-01-01', '2027-01-31'])
  })

  it('knows a leap year', () => {
    expect(monthDays('2028-02-10').days).toHaveLength(29)
    expect(monthDays('2027-02-10').days).toHaveLength(28)
  })

  it('keeps every day of a month in which the clocks change', () => {
    expect(new Set(monthDays('2027-03-01').days).size).toBe(31)
    expect(new Set(monthDays('2027-10-01').days).size).toBe(31)
  })
})

describe('moving about', () => {
  it('steps a day or a week across a month and a year', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2027-03-03', -7)).toBe('2027-02-24')
  })

  it('goes to the same day of the next or previous month', () => {
    expect(shiftMonth('2026-12-14', 1)).toBe('2027-01-14')
    expect(shiftMonth('2027-01-14', -1)).toBe('2026-12-14')
  })

  it('stops at the last day of a shorter month', () => {
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(shiftMonth('2027-03-31', -1)).toBe('2027-02-28')
  })
})

describe('a date in words', () => {
  it('always has the month', () => expect(dateText('2026-12-29', '2026-12-01')).toBe('Tuesday 29 December'))

  it('has the year when it isn’t this one', () =>
    expect(dateText('2027-01-02', '2026-12-29')).toBe('Saturday 2 January 2027'))

  it('names today and tomorrow, and nothing else', () => {
    expect(nearName('2026-12-31', '2026-12-31')).toBe('Today')
    expect(nearName('2027-01-01', '2026-12-31')).toBe('Tomorrow')
    expect(nearName('2026-12-30', '2026-12-31')).toBeNull()
    expect(nearName('2027-01-02', '2026-12-31')).toBeNull()
  })
})
