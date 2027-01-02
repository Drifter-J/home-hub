// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { pretendKeyboard } from '../../tests/units/keyboard'
import { BottomSheet } from './parts'

let keyboard: ReturnType<typeof pretendKeyboard>
beforeEach(() => {
  keyboard = pretendKeyboard()
  render(
    <BottomSheet open onClose={() => {}} title="Add">
      <input aria-label="To-do" defaultValue="Fix shelf" />
    </BottomSheet>,
  )
})
afterEach(() => {
  cleanup()
  keyboard.putBack()
})

/** Whether the browser may still do what it does when fingers move on the field: scroll, zoom or select. */
const allowed = (fingers = 1) => {
  const field = screen.getByLabelText('To-do')
  const touches = Array.from({ length: fingers }, (_, identifier) => ({ identifier, target: field }))
  const move = createEvent.touchMove(field, { touches })
  fireEvent(field, move)
  return !move.defaultPrevented
}

it('a sheet that holds the page still never stops two fingers zooming, or moving round once zoomed in', () => {
  expect(allowed()).toBe(false)
  expect(allowed(2)).toBe(true)
  keyboard.change({ scale: 2 })
  expect(allowed()).toBe(true)
})

it('the page is held on a phone that doesn’t say how much of it can be seen', () => {
  keyboard.putBack()
  expect(window.visualViewport).toBeUndefined()
  expect(allowed()).toBe(false)
})

it('a finger can still change what is selected in the field being typed into', () => {
  const field = screen.getByLabelText<HTMLInputElement>('To-do')
  field.focus()
  field.setSelectionRange(3, 3)
  expect(allowed()).toBe(false)
  field.setSelectionRange(0, 3)
  expect(allowed()).toBe(true)
})
