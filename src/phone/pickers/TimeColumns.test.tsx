// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/**
 * The flows scroll a column in a browser that says when a scroll has ended, and on a machine quick enough that
 * the column's own glide is never caught half way. These are the two cases they can't bring about.
 */
const ROW = 48
const scrollTo = vi.fn<(to?: ScrollToOptions | number) => void>()
const saysScrollEnded = Object.getOwnPropertyDescriptor(window, 'onscrollend')
let time = 600

async function hourColumn() {
  const { TimeColumns } = await import('./TimeColumns')
  time = 600
  render(<TimeColumns time={time} onPick={(change) => (time = change(time))} />)
  return screen.getByRole('radiogroup', { name: 'Hour' })
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  Element.prototype.scrollTo = scrollTo
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  scrollTo.mockClear()
  if (saysScrollEnded) Object.defineProperty(window, 'onscrollend', saysScrollEnded)
})

it('leaves the time alone when the column was moved by the app, not by a person', async () => {
  const hours = await hourColumn()
  /* Its own glide to a new value, caught half way and then at its end. */
  hours.scrollTop = 13 * ROW
  fireEvent.scroll(hours)
  vi.advanceTimersByTime(1000)
  fireEvent(hours, new Event('scrollend'))
  expect(time).toBe(600)
})

it('takes the middle value once a scrolled column is still, in a browser that never says a scroll ended', async () => {
  expect(Reflect.deleteProperty(window, 'onscrollend')).toBe(true)
  expect('onscrollend' in window).toBe(false)
  const hours = await hourColumn()
  fireEvent.touchStart(hours)
  hours.scrollTop = 12 * ROW
  fireEvent.scroll(hours)
  vi.advanceTimersByTime(60)
  /* Still moving: nothing is taken yet. */
  fireEvent.touchMove(hours)
  hours.scrollTop = 13 * ROW
  fireEvent.scroll(hours)
  vi.advanceTimersByTime(60)
  expect(time).toBe(600)
  vi.advanceTimersByTime(60)
  expect(time).toBe(13 * 60)
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 13 * ROW })
})
