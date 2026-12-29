// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { TrainBoard } from '@/shared/live/hooks'
import type { Level, LineStatus, Train } from '@/shared/live/trains'
import { TrainsBlock } from './TrainsBlock'

/** What the wall says when trains aren't running as usual. */
const now = new Date(2027, 0, 14, 10, 20)
const status = (level: Level, text: string, reason = ''): LineStatus => ({ level, text, reason })
const stratford: Train = { seconds: 240, minutes: 4, to: 'Stratford' }

function show(trains: Partial<TrainBoard['trains']>, lines: TrainBoard['status']) {
  const value = { trains: { central: [], mildmay: [], ...trains }, status: lines }
  render(<TrainsBlock now={now} board={{ value, at: now.getTime(), failed: false }} />)
  return screen.getAllByRole('heading').map((title) => title.parentElement?.textContent)
}
afterEach(cleanup)

describe('a line with no trains', () => {
  it('gives the reason, and the next train from the other station', () =>
    expect(show({ mildmay: [stratford] }, { central: status('severe', 'Suspended', 'Signal failure.') })[0]).toBe(
      'East Acton · Central✕ No serviceNo trains from East ActonSignal failure. Try Acton Central: Stratford in 4 min.',
    ))
  it('gives the status when there is no reason, and suggests nothing when both are out', () =>
    expect(
      show({}, { central: status('severe', 'Suspended'), mildmay: status('severe', 'Suspended', 'A fallen tree.') }),
    ).toEqual([
      'East Acton · Central✕ No serviceNo trains from East ActonSuspended',
      'Acton Central · Mildmay✕ No serviceNo trains from Acton CentralA fallen tree.',
    ]))
  it('doesn’t call the end of the day, or an unknown status, a fault', () =>
    expect(show({}, { central: status('ended', 'Service ended') })).toEqual([
      'East Acton · CentralService endedNo more trains tonight',
      'Acton Central · MildmayNo trains listed',
    ]))
})

it('warns about severe delays while trains still run', () =>
  expect(show({ central: [stratford] }, { central: status('severe', 'Severe delays') })[0]).toBe(
    'East Acton · Central! Severe delays4 minStratford',
  ))
