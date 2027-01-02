// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DragHandle } from './DragHandle'

/** The flows drag a row and let it go. These are the ways a drag ends, or never starts, that they can't bring about. */
const onMove = vi.fn<(place: number) => void>()
const ROWS = ['Eggs', 'Rice']
const list = (names: string[]) => (
  <ul>
    {names.map((name, place) => (
      <li key={name}>
        <DragHandle name={name} place={place} count={names.length} onMove={onMove} />
      </li>
    ))}
  </ul>
)
const looks = () => screen.getAllByRole('listitem').map((row) => [row.dataset.drag, row.style.transform])
const AT_REST = [undefined, '']
const press = (with_: PointerEventInit) =>
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Eggs, 1 of 2' }), {
    pointerId: 1,
    clientY: 200,
    ...with_,
  })
const nextFrame = () => new Promise((drawn) => requestAnimationFrame(drawn))

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 52))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  onMove.mockClear()
})

it('puts the row back, and moves nothing, when the phone takes the touch away', async () => {
  render(list(ROWS))
  press({ isPrimary: true })
  fireEvent.pointerMove(window, { pointerId: 1, clientY: 240 })
  await nextFrame()
  expect(looks()).toEqual([
    ['held', 'translateY(40px)'],
    ['aside', 'translateY(-52px)'],
  ])
  fireEvent.pointerCancel(window, { pointerId: 1 })
  expect(looks()).toEqual([AT_REST, AT_REST])
  fireEvent.pointerUp(window, { pointerId: 1, clientY: 240 })
  expect(onMove).not.toHaveBeenCalled()
})

it('puts the others back when the row goes while it is held', async () => {
  const { rerender } = render(list(ROWS))
  press({ isPrimary: true })
  fireEvent.pointerMove(window, { pointerId: 1, clientY: 240 })
  await nextFrame()
  rerender(list(['Rice']))
  await nextFrame()
  expect(looks()).toEqual([AT_REST])
})

it('counts only the rows that are left when another goes while it is held', () => {
  const { rerender } = render(list(['Bread', ...ROWS]))
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Move Eggs, 2 of 3' }), {
    pointerId: 1,
    clientY: 200,
    isPrimary: true,
  })
  rerender(list(ROWS))
  fireEvent.pointerUp(window, { pointerId: 1, clientY: 200 })
  expect(onMove).toHaveBeenCalledExactlyOnceWith(0)
})

it('is held by one finger, and only by the main mouse button', () => {
  render(list(ROWS))
  press({ isPrimary: false })
  press({ isPrimary: true, button: 2 })
  expect(looks()).toEqual([AT_REST, AT_REST])
  press({ isPrimary: true })
  /* A second finger, lifted further down, doesn't let it go. */
  fireEvent.pointerUp(window, { pointerId: 2, clientY: 240 })
  expect(onMove).not.toHaveBeenCalled()
  fireEvent.pointerUp(window, { pointerId: 1, clientY: 240 })
  expect(onMove).toHaveBeenCalledExactlyOnceWith(1)
})
