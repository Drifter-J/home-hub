import { describe, expect, it } from 'vitest'
import { EMPTY } from './parse'
import type { HubData, Todo } from './types'
import { undoChange } from './undo'

const todo = (id: string, title = id): Todo => ({ id, list: 'jaye', title, createdAt: 1 })

describe('undo', () => {
  const a = todo('a')
  const b = todo('b')
  const before: HubData = { ...EMPTY, todos: [a, b] }

  it('leaves untouched lists as the very same objects', () => {
    const after: HubData = { ...before, todos: [a] }
    const result = undoChange(after, before, after)
    expect(result.money).toBe(after.money)
    expect(result.plans).toBe(after.plans)
    expect(result.settings).toBe(after.settings)
  })

  it('changes nothing when a list was only copied', () => {
    const now: HubData = { ...before, todos: [a, b, todo('c')] }
    expect(undoChange(now, before, { ...before, todos: [a, b] }).todos).toBe(now.todos)
  })
})
