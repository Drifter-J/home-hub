// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_LOCAL_ONLY', '1')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  localStorage.setItem('hub-me', 'jay')
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/**
 * An iPhone brings its keyboard up only for a field that is focused before the tap is over. A browser test can't
 * tell that from a field focused a moment later, so this looks from inside the tap.
 */
it('the field of a list has the focus before the tap on its Add is over', async () => {
  history.replaceState(null, '', '/#/todos')
  const { default: PhoneApp } = await import('./PhoneApp')
  render(<PhoneApp />)
  let focused: Element | null = null
  const tapEnds = () => (focused = document.activeElement)
  window.addEventListener('click', tapEnds, { once: true })
  fireEvent.click(screen.getByRole('button', { name: 'Add to Groceries' }))
  expect(focused).toBe(screen.getByLabelText('Item'))
})
