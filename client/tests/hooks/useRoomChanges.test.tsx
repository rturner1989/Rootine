import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useRoomChanges } from '../../src/hooks/useRoomChanges'

function renderChanges(initial: number[] | null) {
  const onChange = vi.fn()
  const view = renderHook(({ ids }: { ids: number[] | null }) => useRoomChanges(ids, onChange), {
    initialProps: { ids: initial },
  })
  return { ...view, onChange }
}

describe('useRoomChanges', () => {
  it('says nothing on the first render, or when the same rooms come back', () => {
    const { rerender, onChange } = renderChanges([1, 2])
    rerender({ ids: [1, 2] })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('reports rooms added and removed', () => {
    const { rerender, onChange } = renderChanges([1, 2])
    rerender({ ids: [2, 3] })
    expect(onChange).toHaveBeenLastCalledWith({ added: [3], removed: [1] })
  })

  it('takes the first known list as no change, and compares across a gap in knowing', () => {
    const { rerender, onChange } = renderChanges(null)
    rerender({ ids: [1] })
    expect(onChange).not.toHaveBeenCalled()

    rerender({ ids: null })
    rerender({ ids: [1, 2] })
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ added: [2], removed: [] })
  })

  it('reports the first room arriving', () => {
    const { rerender, onChange } = renderChanges([])
    rerender({ ids: [5] })
    expect(onChange).toHaveBeenLastCalledWith({ added: [5], removed: [] })
  })
})
