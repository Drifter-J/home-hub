import { describe, expect, it } from 'vitest'
import { outcomeOf } from './outcome'

describe('what happened to a change that was sent', () => {
  it('counts a save that came back with its row as saved', () =>
    expect(outcomeOf({ status: 201, error: null, rows: 1 })).toBe('saved'))

  it('keeps a change for later when there was no answer at all', () =>
    expect(outcomeOf({ status: 0, error: { code: '' } })).toBe('retry'))

  it.each([408, 429, 500, 502, 503, 504, 520])('keeps a change for later after a %i', (status) =>
    expect(outcomeOf({ status, error: { code: 'PGRST000' } })).toBe('retry'),
  )

  it('keeps a change for later when the sign-in has run out', () => {
    expect(outcomeOf({ status: 401, error: { code: 'PGRST303' } })).toBe('retry')
    expect(outcomeOf({ status: 403, error: { code: 'PGRST301' } })).toBe('retry')
  })

  it('keeps a change for later after a gateway page with no code', () =>
    expect(outcomeOf({ status: 502, error: {} })).toBe('retry'))

  it('undoes a change the database turned down', () => {
    expect(outcomeOf({ status: 403, error: { code: '42501' } })).toBe('refused')
    expect(outcomeOf({ status: 400, error: { code: '23514' } })).toBe('refused')
    expect(outcomeOf({ status: 409, error: { code: '23505' } })).toBe('refused')
  })

  it('undoes a save the row rules turned away without an error', () =>
    expect(outcomeOf({ status: 200, error: null, rows: 0 })).toBe('refused'))
})
