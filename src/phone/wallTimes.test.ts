import { expect, it } from 'vitest'
import { withKeys } from './wallTimes'

it('gives two wall times that are the same different keys', () => {
  const lunch = { from: 720, to: 780 }
  const keys = withKeys([lunch, { from: 450, to: 540 }, { ...lunch }]).map(({ key }) => key)
  expect(new Set(keys).size).toBe(3)
})

it('keeps a row’s key when its time changes, so the row isn’t replaced while it is in use', () => {
  const evening = { from: 1050, to: 1140 }
  const keys = (from: number) => withKeys([{ from, to: 540 }, evening]).map(({ key }) => key)
  expect(keys(405)).toEqual(keys(450))
})
