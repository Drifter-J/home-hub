// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** The phone's own share sheet, which a browser flow can't open or close. The flow covers the download. */
const FAILED = 'Couldn’t export. Try again.'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_LOCAL_ONLY', '1')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  localStorage.setItem('hub-me', 'jay')
  const shares = { mel: 500, jay: 500 }
  const pizza = { kind: 'expense', id: 'a', date: '2027-01-14', title: 'Pizza', pence: 1000, paidBy: 'jay', shares }
  localStorage.setItem('hub-data-v1', JSON.stringify({ money: [{ ...pizza, createdAt: 1 }] }))
  history.replaceState(null, '', '/#/money')
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  /* The test browser has no share sheet of its own, so these two were only added here. */
  Reflect.deleteProperty(navigator, 'canShare')
  Reflect.deleteProperty(navigator, 'share')
})

async function exportWith(share: (data: ShareData) => Promise<void>, buttons = ['More actions', 'Export CSV']) {
  Object.assign(navigator, { canShare: () => true, share })
  const { default: PhoneApp } = await import('./PhoneApp')
  render(<PhoneApp />)
  for (const name of buttons) await act(async () => fireEvent.click(screen.getByRole('button', { name })))
}

it('hands the file to the share sheet', async () => {
  const share = vi.fn<(data: ShareData) => Promise<void>>(() => Promise.resolve())
  await exportWith(share)
  const file = share.mock.calls[0]?.[0].files?.[0]
  expect(file?.name).toMatch(/^home-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(file?.type).toBe('text/csv')
  expect(screen.queryByText(FAILED)).toBeNull()
})

it('says nothing when the share sheet is closed', async () => {
  await exportWith(() => Promise.reject(new DOMException('Closed', 'AbortError')))
  expect(screen.queryByText(FAILED)).toBeNull()
})

it('says so when sharing fails', async () => {
  await exportWith(() => Promise.reject(new DOMException('Refused', 'NotAllowedError')))
  expect(screen.getByText(FAILED)).toBeTruthy()
})

it('says so when a copy of everything can’t be shared either', async () => {
  history.replaceState(null, '', '/#/more')
  await exportWith(() => Promise.reject(new DOMException('Refused', 'NotAllowedError')), ['Export my data'])
  expect(screen.getByText(FAILED)).toBeTruthy()
})
