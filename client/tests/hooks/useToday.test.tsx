import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToday } from '../../src/hooks/useToday'

vi.mock('../../src/hooks/useAuth', () => ({
  useAuth: () => ({ user: { timezone: 'Pacific/Auckland' } }),
}))

describe('useToday', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-10T11:30:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("is today in the user's timezone", () => {
    const { result } = renderHook(() => useToday())

    expect(result.current).toBe('2026-06-10')
  })

  it("moves to the next day at the user's midnight", () => {
    const { result } = renderHook(() => useToday())

    act(() => {
      vi.advanceTimersByTime(31 * 60 * 1000)
    })

    expect(result.current).toBe('2026-06-11')
  })

  it('re-arms for the following midnight once the day has moved', () => {
    const { result } = renderHook(() => useToday())

    act(() => {
      vi.advanceTimersByTime(31 * 60 * 1000)
    })
    act(() => {
      vi.advanceTimersByTime(24 * 60 * 60 * 1000)
    })

    expect(result.current).toBe('2026-06-12')
  })

  it('catches up on focus when the midnight timer never fired', () => {
    const { result } = renderHook(() => useToday())

    vi.setSystemTime(new Date('2026-06-12T02:00:00Z'))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(result.current).toBe('2026-06-12')
  })
})
