// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { PlanSheet } from './screens/PlanSheet'

/* The picker's columns scroll to their time, and jsdom can't scroll. */
beforeEach(() => {
  Element.prototype.scrollTo = () => {}
})
afterEach(cleanup)

/** The time picker never gives an end before its start, so a flow can't bring this about. */
it('a plan that ends before it starts says so, has no length, and can’t be saved', () => {
  const draft = { title: 'Lunch', owner: 'jay', date: '2027-01-14', start: 14 * 60, end: 13 * 60 } as const
  render(<PlanSheet draft={draft} me="jay" onClose={() => {}} />)
  expect(screen.getByText('The end needs to be after the start.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Save plan' })).toHaveProperty('disabled', true)
  const time = screen.getByRole('button', { name: 'Time, 14:00 to 13:00' })
  expect(time.textContent).toBe('14:0013:00')
  fireEvent.click(time)
  expect(screen.getByRole('button', { name: /^Done/ }).textContent).toBe('Done')
})
