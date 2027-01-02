// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/**
 * Save is switched off until a form is complete, and the flows check that. Some keyboards can send a form
 * without its button, so each form also has to refuse by itself.
 */
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_LOCAL_ONLY', '1')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  localStorage.setItem('hub-me', 'jay')
  const shares = { mel: 500, jay: 500 }
  const pizza = { kind: 'expense', id: 'a', date: '2027-01-14', title: 'Pizza', pence: 1000, paidBy: 'jay', shares }
  localStorage.setItem('hub-data-v1', JSON.stringify({ money: [{ ...pizza, createdAt: 1 }] }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it.each([
  ['a plan with no name', 'calendar', 'Add a plan', 'Plan', ''],
  ['an expense with no cost', 'money', 'Add expense', 'What for', 'Groceries'],
  ['a payment of more than is owed', 'money', 'Settle up', 'Amount in pounds', '900'],
  ['a group with no name', 'money', 'New group', 'Name', ' '],
  ['a to-do with no name', 'todos', 'Add to a list', 'To-do', ' '],
])('%s is not saved', async (_name, screenPath, open, label, typed) => {
  history.replaceState(null, '', `/#/${screenPath}`)
  const { default: PhoneApp } = await import('./PhoneApp')
  render(<PhoneApp />)
  /* New groups are started from the list of them, and a payment from the sheet of actions. */
  if (open === 'New group') fireEvent.click(screen.getByRole('button', { name: 'Group, Home' }))
  if (open === 'Settle up') fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
  if (open) fireEvent.click(screen.getByRole('button', { name: open }))
  await act(() => new Promise((drawn) => setTimeout(drawn, 20)))
  const field = screen.getByLabelText(label)
  fireEvent.change(field, { target: { value: typed } })
  const before = localStorage.getItem('hub-data-v1')
  const form = field.closest('form')
  if (!form) throw new Error('The field is not in a form')
  fireEvent.submit(form)
  expect(localStorage.getItem('hub-data-v1')).toBe(before)
  /* Still open, with what was typed. */
  expect(field.isConnected).toBe(true)
})
