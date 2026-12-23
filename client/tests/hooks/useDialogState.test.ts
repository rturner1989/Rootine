import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDialogState } from '../../src/hooks/useDialogState'

describe('useDialogState', () => {
  it('gives each open a new key, and keeps it while closing', () => {
    const { result } = renderHook(() => useDialogState())
    expect(result.current.isOpen).toBe(false)

    act(() => result.current.open())
    const firstKey = result.current.openKey
    expect(result.current.isOpen).toBe(true)

    act(() => result.current.close())
    expect(result.current).toMatchObject({ isOpen: false, openKey: firstKey })

    act(() => result.current.open())
    expect(result.current.openKey).not.toBe(firstKey)
  })
})
