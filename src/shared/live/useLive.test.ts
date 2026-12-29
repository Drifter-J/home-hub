// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useTrains } from './hooks'
import { useLive } from './useLive'

const settle = () => act(() => vi.advanceTimersByTimeAsync(0))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('counts an answer that makes no sense as a failure', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ message: 'Under maintenance' })))
  const { result } = renderHook(() => useTrains())
  await settle()
  expect(result.current).toEqual({ value: null, at: 0, failed: true })
})

it('drops an answer that arrives after the screen has closed', async () => {
  let give = (_value: string) => {}
  const load = vi.fn<() => Promise<string>>(() => new Promise<string>((resolve) => (give = resolve)))
  const { unmount } = renderHook(() => useLive(load, 30_000))
  unmount()
  give('too late')
  await settle()
  /* Nothing was kept, so the next screen has to ask for itself. */
  const { result } = renderHook(() => useLive(load, 30_000))
  expect(result.current.value).toBeNull()
  expect(load).toHaveBeenCalledTimes(2)
})
