// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pretendKeyboard } from '../../tests/units/keyboard'
import { BottomSheet } from './parts'

const SCREEN = 800
const LEFT = 500

let keyboard: ReturnType<typeof pretendKeyboard>
beforeEach(() => {
  vi.stubGlobal('innerHeight', SCREEN)
  keyboard = pretendKeyboard()
})
afterEach(() => {
  cleanup()
  keyboard.putBack()
  vi.unstubAllGlobals()
})

const openSheet = () => {
  render(
    <BottomSheet open onClose={() => {}} title="Add">
      <input aria-label="To-do" />
    </BottomSheet>,
  )
  return screen.getByRole('dialog', { name: 'Add' })
}
/** How far the sheet is told to rise, and how much of the screen it is told is left. Empty is where it always sits. */
const placeOf = (sheet: HTMLElement) =>
  ['--keyboard-rise', '--keyboard-room'].map((name) => sheet.style.getPropertyValue(name))

it('a sheet rises above the keyboard and fits the room left, then goes back down', () => {
  const sheet = openSheet()
  expect(placeOf(sheet)).toEqual(['', ''])
  keyboard.change({ height: LEFT })
  expect(placeOf(sheet)).toEqual(['300px', '500px'])
  keyboard.change({ height: SCREEN })
  expect(placeOf(sheet)).toEqual(['', ''])
})

it('a sheet that opens with the keyboard already up starts above it', () => {
  keyboard.change({ height: LEFT })
  expect(placeOf(openSheet())).toEqual(['300px', '500px'])
})

it('a sheet rises less when the phone has slid the page up, and never goes below the screen', () => {
  const sheet = openSheet()
  keyboard.change({ height: LEFT })
  keyboard.change({ offsetTop: 120 }, 'scroll')
  expect(placeOf(sheet)).toEqual(['180px', '500px'])
  keyboard.change({ offsetTop: 310 }, 'scroll')
  expect(placeOf(sheet)).toEqual(['0px', '500px'])
})

it.each([
  ['a browser’s toolbar', { height: SCREEN - 50 }],
  ['zooming in', { height: SCREEN / 2, scale: 2 }],
])('%s is not taken for a keyboard', (_what, seen) => {
  const sheet = openSheet()
  keyboard.change(seen)
  expect(placeOf(sheet)).toEqual(['', ''])
})

it('the field being typed into is scrolled to the middle of the sheet, and nothing else is', () => {
  const sheet = openSheet()
  const field = screen.getByLabelText('To-do')
  sheet.getBoundingClientRect = () => new DOMRect(0, 88, 390, 400)
  field.getBoundingClientRect = () => new DOMRect(0, 460, 390, 44)
  field.blur()
  keyboard.change({ height: LEFT })
  expect(sheet.scrollTop).toBe(0)
  field.focus()
  keyboard.change({ height: LEFT - 40 })
  /* The field's middle was at 482 and the sheet's is at 288. */
  expect(sheet.scrollTop).toBe(194)
})
