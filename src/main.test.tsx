// @vitest-environment jsdom
import { act } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('./App.tsx', () => ({ default: () => <p>The app</p> }))

const replace = vi.fn<(href: string) => void>()
const visit = async (href: string) => {
  const { protocol, hostname } = new URL(href)
  vi.stubGlobal('location', { href, protocol, hostname, replace })
  await act(() => import('./main'))
}

beforeEach(() => {
  vi.resetModules()
  replace.mockClear()
  document.body.innerHTML = '<div id="root"></div>'
})
afterEach(() => vi.unstubAllGlobals())

it('moves from the insecure address to the secure one, keeping the page', async () => {
  await visit('http://hub.example.test/wall?rotate=90')
  expect(replace).toHaveBeenCalledExactlyOnceWith('https://hub.example.test/wall?rotate=90')
})

it('stays put on the secure address, and shows the app', async () => {
  await visit('https://hub.example.test/')
  expect(replace).not.toHaveBeenCalled()
  expect(document.body.textContent).toBe('The app')
})

it('says what is wrong if the page has nowhere to put the app', async () => {
  document.body.innerHTML = ''
  await expect(visit('https://hub.example.test/')).rejects.toThrow('index.html has no #root element')
})
