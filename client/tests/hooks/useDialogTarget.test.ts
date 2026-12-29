import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDialogTarget } from '../../src/hooks/useDialogTarget'

type Target = { kind: 'edit'; name: string }

describe('useDialogTarget', () => {
  it('opens on a record with a fresh key each time, and keeps it through closing', () => {
    const { result } = renderHook(() => useDialogTarget<Target>())

    act(() => result.current.open({ kind: 'edit', name: 'Kitchen' }))
    expect(result.current.dialog).toEqual({ kind: 'edit', name: 'Kitchen', isOpen: true, key: 1 })

    act(() => result.current.close())
    expect(result.current.dialog).toEqual({ kind: 'edit', name: 'Kitchen', isOpen: false, key: 1 })

    act(() => result.current.open({ kind: 'edit', name: 'Hall' }))
    expect(result.current.dialog?.key).toBe(2)
  })

  it('knows the person closed this opening, and a fresh opening is not closed', () => {
    const { result } = renderHook(() => useDialogTarget<Target>())

    act(() => result.current.open({ kind: 'edit', name: 'Kitchen' }))
    expect(result.current.wasDismissed()).toBe(false)
    act(() => result.current.close())
    expect(result.current.wasDismissed()).toBe(true)

    act(() => result.current.open({ kind: 'edit', name: 'Hall' }))
    expect(result.current.wasDismissed()).toBe(false)
  })
})
