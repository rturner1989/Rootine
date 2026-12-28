import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useRoomChanges } from '../../src/hooks/useRoomChanges'

function renderChanges(initial: number[]) {
  const onChange = vi.fn()
  const view = renderHook(({ ids }) => useRoomChanges(ids, onChange), { initialProps: { ids: initial } })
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
    expect(onChange).toHaveBeenLastCalledWith({ added: [3], removed: [1], hadNone: false })
  })

  it('says when the first room arrives', () => {
    const { rerender, onChange } = renderChanges([])
    rerender({ ids: [5] })
    expect(onChange).toHaveBeenLastCalledWith({ added: [5], removed: [], hadNone: true })
  })
})
