import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useLocalStorageState } from '../../src/hooks/useLocalStorageState'

describe('useLocalStorageState', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('starts from the default when nothing is stored', () => {
    const { result } = renderHook(() => useLocalStorageState('view', 'list'))
    expect(result.current[0]).toBe('list')
  })

  it('reads a stored value back', () => {
    localStorage.setItem('view', JSON.stringify('month'))
    const { result } = renderHook(() => useLocalStorageState('view', 'list'))
    expect(result.current[0]).toBe('month')
  })

  it('writes every change', () => {
    const { result } = renderHook(() => useLocalStorageState('filters', { petSafe: false }))

    act(() => result.current[1]({ petSafe: true }))

    expect(JSON.parse(localStorage.getItem('filters') ?? 'null')).toEqual({ petSafe: true })
  })

  it('falls back to the default when the stored value is not JSON', () => {
    localStorage.setItem('view', '{not json')
    const { result } = renderHook(() => useLocalStorageState('view', 'list'))
    expect(result.current[0]).toBe('list')
  })

  it('keeps working in memory when storage refuses writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const { result } = renderHook(() => useLocalStorageState('view', 'list'))

    act(() => result.current[1]('week'))

    expect(result.current[0]).toBe('week')
  })
})
