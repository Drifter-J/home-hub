// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The parts of the wall's test panel that depend on the device it runs on. */
const fact = (name: string) => screen.getByText(name).nextElementSibling?.textContent
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const press = (name: string) => act(() => fireEvent.click(screen.getByRole('button', { name })))

async function open(query = '?on=always&panel') {
  history.replaceState(null, '', `/wall${query}`)
  const { default: WallTest } = await import('./WallTest')
  const shown = render(<WallTest />)
  await wait(0)
  return shown
}
const give = (name: string, value: unknown) =>
  Object.defineProperty(navigator, name, { value, configurable: true, writable: true })

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ now: new Date(2027, 0, 14, 10, 59, 50) })
  /* Frames are only counted, and drawing thousands of them would make these tests slow. */
  vi.stubGlobal('requestAnimationFrame', () => 0)
  /* There is no layout here, so nothing ever changes size. */
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  localStorage.clear()
  vi.stubEnv('VITE_LOCAL_ONLY', '1')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  /* As on a browser with no canvas: the goat is left out, and everything else still works. */
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(navigator, 'getBattery')
  Reflect.deleteProperty(navigator, 'wakeLock')
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the battery', () => {
  it('is read at the start and every hour', async () => {
    const battery = { level: 0.8, charging: true }
    give('getBattery', () => Promise.resolve(battery))
    await open()
    expect(fact('Battery')).toBe('80%, charging')
    Object.assign(battery, { level: 0.5, charging: false })
    await wait(15_000)
    expect(fact('Battery')).toBe('50%')
    expect(screen.getByText(/^Hourly check: \d+ frames a second, battery 50%$/)).toBeTruthy()
    battery.charging = true
    vi.setSystemTime(new Date(2027, 0, 14, 11, 59, 50))
    await wait(15_000)
    expect(fact('Battery')).toBe('50%, charging')
  })

  it('is left out when the browser won’t say', async () => {
    give('getBattery', () => Promise.reject(new Error('not allowed')))
    await open()
    expect(fact('Battery')).toBe('Not available')
    await wait(15_000)
    expect(screen.getByText(/^Hourly check: \d+ frames a second$/)).toBeTruthy()
  })

  it('shows one that starts out not charging', async () => {
    give('getBattery', () => Promise.resolve({ level: 0.3, charging: false }))
    await open()
    expect(fact('Battery')).toBe('30%')
  })
})

describe('keeping the screen awake', () => {
  /** A lock like the browser's: it says when it is released, whoever released it. */
  const lock = () => {
    const events = new EventTarget()
    const release = vi.fn<() => Promise<void>>(() => {
      events.dispatchEvent(new Event('release'))
      return Promise.resolve()
    })
    return { release, addEventListener: events.addEventListener.bind(events) }
  }

  it('says when the browser lets go, and gives it back when the wall closes', async () => {
    const held = lock()
    give('wakeLock', { request: () => Promise.resolve(held) })
    const { unmount } = await open()
    expect(fact('Kept awake')).toBe('Yes')
    await act(() => held.release())
    expect(fact('Kept awake')).toBe('Lost')
    held.release.mockClear()
    unmount()
    expect(held.release).toHaveBeenCalledOnce()
  })

  it('lets the screen sleep whenever the wall is off', async () => {
    /* On from 11:00 to 11:01. It is ten seconds to eleven. */
    const settings = { wallTimes: [{ from: 660, to: 661 }], wakeMinutes: 10 }
    localStorage.setItem('hub-data-v1', JSON.stringify({ settings }))
    const held = lock()
    const request = vi.fn<() => Promise<typeof held>>(() => Promise.resolve(held))
    give('wakeLock', { request })
    await open('')
    /* A screen switched on while the wall is off is not kept on either. */
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(request).not.toHaveBeenCalled()

    await wait(15_000)
    expect(request).toHaveBeenCalledOnce()
    expect(held.release).not.toHaveBeenCalled()
    await wait(60_000)
    expect(held.release).toHaveBeenCalledOnce()

    press('Wake the wall')
    await wait(9 * 60_000)
    expect(request).toHaveBeenCalledTimes(2)
    expect(held.release).toHaveBeenCalledOnce()
    await wait(2 * 60_000)
    expect(held.release).toHaveBeenCalledTimes(2)
  })

  it('gives back a lock that arrives after the wall has closed', async () => {
    const held = lock()
    let arrive = () => {}
    give('wakeLock', { request: () => new Promise((resolve) => (arrive = () => resolve(held))) })
    const { unmount } = await open()
    unmount()
    arrive()
    await wait(0)
    expect(held.release).toHaveBeenCalledOnce()
  })

  it.each([
    ['refuses', { request: () => Promise.reject(new Error('low battery')) }, 'Refused'],
    ['can’t', undefined, 'Not available on this address'],
  ])('says when the browser %s', async (_name, wakeLock, shown) => {
    if (wakeLock) give('wakeLock', wakeLock)
    await open()
    expect(fact('Kept awake')).toBe(shown)
  })
})

describe('the log', () => {
  it('notes the Wi-Fi and whether the page can be seen, until it is cleared', async () => {
    await open()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => {
      dispatchEvent(new Event('offline'))
      dispatchEvent(new Event('online'))
      document.dispatchEvent(new Event('visibilitychange'))
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const entries = () => screen.getAllByRole('listitem').map((entry) => entry.lastChild?.textContent)
    expect(entries().slice(0, 4)).toEqual(['Page visible', 'Page hidden', 'Wi-Fi back', 'Wi-Fi lost'])
    press('Clear log')
    expect(screen.queryByText('Wi-Fi lost')).toBeNull()
  })
})

describe('the panel', () => {
  it('follows the size of the screen', async () => {
    await open()
    act(() => {
      Object.assign(window, { innerWidth: 1920, innerHeight: 1080 })
      dispatchEvent(new Event('resize'))
    })
    expect(fact('Screen')).toBe('1920 × 1080, turned 90°')
  })

  it('says when full screen is refused', async () => {
    Object.assign(document.documentElement, { requestFullscreen: () => Promise.reject(new Error('no')) })
    await open()
    press('Full screen')
    await wait(0)
    expect(screen.getByText('Full screen refused')).toBeTruthy()
  })

  it('closes', async () => {
    await open()
    press('Close')
    expect(screen.queryByRole('heading', { name: 'Wall test' })).toBeNull()
  })

  it('says when the wall has no on times', async () => {
    localStorage.setItem('hub-data-v1', JSON.stringify({ settings: { wallTimes: [], wakeMinutes: 10 } }))
    await open('?panel')
    press('Wake the wall')
    expect(fact('Wall times')).toBe('Off until woken')
  })
})

it('keeps going when storage is blocked', async () => {
  for (const name of ['getItem', 'setItem'] as const)
    vi.spyOn(Storage.prototype, name).mockImplementation(() => {
      throw new Error('blocked')
    })
  await open()
  expect(screen.getByRole('region', { name: 'Calendar' })).toBeTruthy()
})

it('one broken block doesn’t take the others with it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.doMock('./blocks/CalendarBlock', () => ({
    CalendarBlock: () => {
      throw new Error('Broken on purpose')
    },
  }))
  await open()
  vi.doUnmock('./blocks/CalendarBlock')
  expect(screen.getByText('The calendar hit a problem')).toBeTruthy()
  expect(screen.getByRole('region', { name: 'To-dos' })).toBeTruthy()
})
