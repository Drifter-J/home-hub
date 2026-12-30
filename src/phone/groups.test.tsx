// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** What the other phone saves while a sheet is open here, which one person can't cause on their own. */
const trip = { id: 'g', name: 'Japan', currency: 'JPY', createdAt: 1 }
const shares = { meldee: 1600, jaye: 1600 }
const ramen = { kind: 'expense', id: 'a', title: 'Ramen', date: '2027-01-14', createdAt: 1, pence: 3200, shares }
const inYen = { ...ramen, paidBy: 'jaye', group: 'g', currency: 'JPY' }
const settle = () => act(() => new Promise((drawn) => setTimeout(drawn, 20)))
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
async function open(data: object) {
  localStorage.setItem('hub-data-v1', JSON.stringify(data))
  const { default: PhoneApp } = await import('./PhoneApp')
  render(<PhoneApp />)
}
const arrives = async (data: object) => {
  act(() => void dispatchEvent(new StorageEvent('storage', { key: 'hub-data-v1', newValue: JSON.stringify(data) })))
  await settle()
}

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_LOCAL_ONLY', '1')
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  localStorage.setItem('hub-me', 'jaye')
  history.replaceState(null, '', '/#/money')
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('closes what was being added to a group that is deleted, so it can’t go into Home by mistake', async () => {
  await open({ groups: [trip] })
  await press('Group, Home')
  await press(/^Japan/)
  await press('Add expense')
  expect(screen.queryByLabelText('Cost in yen')).not.toBeNull()
  await arrives({})
  expect(screen.queryByLabelText(/^Cost in/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Group, Home' })).not.toBeNull()
})

it('keeps a payment in the currency it was started in, and says when that has been settled', async () => {
  await open({ groups: [trip], money: [inYen] })
  await press('Group, Home')
  await press(/^Japan/)
  await press('Settle up')
  type('Amount in yen', '1000')
  /* Pounds are offered first, but are not what is being paid. */
  const taxi = { ...inYen, id: 'b', title: 'Taxi', currency: 'GBP' }
  await arrives({ groups: [trip], money: [inYen, taxi] })
  expect(screen.getByLabelText<HTMLInputElement>('Amount in yen').value).toBe('1000')
  await arrives({ groups: [trip], money: [taxi] })
  expect(screen.queryByText('Nothing is owed in yen any more.')).not.toBeNull()
  /* It asks again rather than pick another currency itself. */
  await arrives({ groups: [trip], money: [taxi, { ...taxi, id: 'c', currency: 'EUR' }] })
  expect(screen.getByRole('combobox', { name: 'What to settle' }).textContent).toBe('Choose one')
})
