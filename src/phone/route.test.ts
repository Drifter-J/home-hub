// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useSay } from './route'

it('a message is dropped quietly when there is nowhere to show it', () => {
  const { result } = renderHook(() => useSay())
  expect(() => result.current('Done')).not.toThrow()
})
