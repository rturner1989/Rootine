import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useHeightTransition } from '../../src/hooks/useHeightTransition'
import { DURATION, INSTANT, TRANSITION } from '../../src/utils/motion'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('applies heights at once while a dialog opens, and animates them after', () => {
  const { result } = renderHook(() => useHeightTransition())
  expect(result.current).toBe(INSTANT)

  act(() => vi.advanceTimersByTime(DURATION.large * 1000 - 1))
  expect(result.current).toBe(INSTANT)

  act(() => vi.advanceTimersByTime(1))
  expect(result.current).toBe(TRANSITION.standard)
})
