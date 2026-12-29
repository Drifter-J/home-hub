import { expect, it } from 'vitest'
import { withKeys } from './wallTimes'

it('gives two wall times that are the same different keys', () => {
  const lunch = { from: 720, to: 780 }
  const keys = withKeys([lunch, { from: 450, to: 540 }, { ...lunch }]).map(({ key }) => key)
  expect(new Set(keys).size).toBe(3)
})
