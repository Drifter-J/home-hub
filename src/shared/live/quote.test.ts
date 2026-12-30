// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { trackListeners } from '../../../tests/units/listeners'
import { londonDay, quoteLength } from './quote'

let forget = () => {}
const pretend = await vi.hoisted(() => import('../../../tests/units/supabase'))
vi.mock('@supabase/supabase-js', () => pretend)
const { server } = pretend

/** When the wall asks for the quote of the day, and what it does with the answer, against a pretend server. */
const MINUTE = 60_000
const FIRST = { quote: 'Well done is better than well said.', author: 'Benjamin Franklin' }
const SECOND = { quote: 'Less is more.', author: 'Unknown' }
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** The wall, signed in and showing. The day it asks for follows the clock, as it does on the wall. */
async function open(role: string | null = 'wall') {
  const { useQuote } = await import('./useQuote')
  if (role) {
    server.rows.members = { role }
    server.session({ user: { id: 'u1' } })
  }
  await wait(1)
  const shown = renderHook(() => useQuote(londonDay(new Date())))
  await wait(1)
  return { ...shown, quote: () => shown.result.current, look: () => act(() => shown.rerender()) }
}

beforeEach(() => {
  vi.resetModules()
  pretend.reset()
  forget = trackListeners()
  /* A summer morning: London is an hour ahead of the clock the tests are written in. */
  vi.useFakeTimers({ now: new Date('2027-07-14T09:00:00Z') })
  localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'placeholder')
  vi.stubEnv('VITE_LOCAL_ONLY', '')
})
afterEach(() => {
  cleanup()
  forget()
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('an answer that can’t be shown', () => {
  it.each([
    ['a failed request', null],
    ['no author', { quote: 'Less is more.', author: ' ' }],
    ['no quote', { quote: '', author: 'Unknown' }],
    ['something else entirely', 'Under maintenance'],
    ['a quote that isn’t text', { quote: 7, author: 'Unknown' }],
  ])('counts as missing: %s', async (_what, answer) => {
    server.quote = () => answer
    expect((await open()).quote()).toBeNull()
  })

  it('is not asked for again for half an hour', async () => {
    const wall = await open()
    await wait(29 * MINUTE)
    expect(server.askedQuote).toBe(1)
    server.quote = () => FIRST
    await wait(MINUTE)
    expect(server.askedQuote).toBe(2)
    expect(wall.quote()).toEqual(expect.objectContaining(FIRST))
  })

  it('still waits half an hour when the wall goes off and on again', async () => {
    const wall = await open()
    wall.unmount()
    await wait(10 * MINUTE)
    await open()
    expect(server.askedQuote).toBe(1)
    await wait(20 * MINUTE)
    expect(server.askedQuote).toBe(2)
  })
})

describe('a quote that arrived', () => {
  beforeEach(() => {
    server.quote = () => FIRST
  })

  it('is kept all day without asking again, however often the wall goes off and on', async () => {
    const wall = await open()
    await wait(6 * 60 * MINUTE)
    wall.unmount()
    expect((await open()).quote()).toEqual(expect.objectContaining(FIRST))
    expect(server.askedQuote).toBe(1)
  })

  it('gives way to a new one a minute after midnight in London', async () => {
    const wall = await open()
    server.quote = () => SECOND
    /* 23:59 in London, which is 22:59 by the clock these tests are written in. */
    vi.setSystemTime(new Date('2027-07-14T22:59:30Z'))
    await wall.look()
    expect(wall.quote()).toEqual(expect.objectContaining(FIRST))
    vi.setSystemTime(new Date('2027-07-14T23:00:00Z'))
    await wall.look()
    /* Yesterday's goes at once. The server is given a minute to reach the new day too. */
    expect(wall.quote()).toBeNull()
    await wait(MINUTE - 1000)
    expect(server.askedQuote).toBe(1)
    await wait(1000)
    expect(server.askedQuote).toBe(2)
    expect(wall.quote()).toEqual(expect.objectContaining(SECOND))
  })

  it('is not shown the next day if the new one can’t be fetched', async () => {
    const wall = await open()
    server.quote = () => null
    vi.setSystemTime(new Date('2027-07-15T08:00:00Z'))
    await wall.look()
    await wait(1)
    expect(server.askedQuote).toBe(2)
    expect(wall.quote()).toBeNull()
  })
})

describe('when there is nothing to ask', () => {
  it('doesn’t ask while the wall is hidden, and asks when it shows again', async () => {
    server.quote = () => FIRST
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const wall = await open()
    expect(server.askedQuote).toBe(0)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await wait(1)
    expect(wall.quote()).toEqual(expect.objectContaining(FIRST))
    hidden.mockRestore()
  })

  it('asks once when it is started twice at the same moment, as it is in development', async () => {
    server.quote = () => FIRST
    const { useQuote } = await import('./useQuote')
    server.rows.members = { role: 'wall' }
    server.session({ user: { id: 'u1' } })
    await wait(1)
    const both = [1, 2].map(() => renderHook(() => useQuote(londonDay(new Date()))))
    await wait(1)
    expect(both.map((shown) => shown.result.current?.author)).toEqual([FIRST.author, FIRST.author])
    expect(server.askedQuote).toBe(1)
  })

  it('has no quote without an account, and never asks for one', async () => {
    server.quote = () => FIRST
    expect((await open(null)).quote()).toBeNull()
    await wait(60 * MINUTE)
    expect(server.askedQuote).toBe(0)
  })

  it('leaves no timer behind when the wall goes off', async () => {
    const wall = await open()
    wall.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

it('steps a longer quote down to a size that fits the card', () => {
  expect([75, 76, 90, 91, 110].map((length) => quoteLength('é'.repeat(length)))).toEqual([
    'short',
    'medium',
    'medium',
    'long',
    'long',
  ])
})

it('is never loaded by the phone app', () => {
  const phone = readdirSync('src/phone', { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file))
  expect(phone.length).toBeGreaterThan(5)
  const loading = phone.filter((file) =>
    /useQuote|askQuote|live\/quote|QuoteBlock|\/wall\//.test(readFileSync(join('src/phone', file), 'utf8')),
  )
  expect(loading).toEqual([])
})
