// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorGuard } from './ErrorGuard'

let broken = true
function Part() {
  if (broken) throw new Error('Broken on purpose')
  return <p>Working</p>
}
const reload = vi.fn<() => void>()

beforeEach(() => {
  broken = true
  reload.mockClear()
  vi.useFakeTimers()
  vi.stubGlobal('location', { reload })
  /* React reports every error a boundary catches. */
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('a broken part shows its message, and tries again after a minute', () => {
  render(<ErrorBoundary fallback="It hit a problem">{<Part />}</ErrorBoundary>)
  expect(screen.getByText('It hit a problem')).toBeTruthy()
  broken = false
  act(() => void vi.advanceTimersByTime(59_999))
  expect(screen.queryByText('Working')).toBeNull()
  act(() => void vi.advanceTimersByTime(1))
  expect(screen.getByText('Working')).toBeTruthy()
})

it('a broken app loads itself again after 30 seconds', () => {
  render(<ErrorGuard>{<Part />}</ErrorGuard>)
  expect(screen.getByRole('alert').textContent).toMatch('Nothing you saved is lost.')
  vi.advanceTimersByTime(30_000)
  expect(reload).toHaveBeenCalledOnce()
})

it('a broken app can be loaded again at once', () => {
  render(<ErrorGuard>{<Part />}</ErrorGuard>)
  fireEvent.click(screen.getByRole('button', { name: 'Load again now' }))
  expect(reload).toHaveBeenCalledOnce()
})
