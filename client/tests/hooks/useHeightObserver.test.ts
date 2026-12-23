import { renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useHeightObserver } from '../../src/hooks/useHeightObserver'

afterEach(() => vi.unstubAllGlobals())

it('reports the height on mount and on each change, and stops when the element goes', () => {
  let resizeTo: (height: number) => void = () => {}
  const disconnect = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: (entries: { contentRect: { height: number } }[]) => void) {
        resizeTo = (height) => callback([{ contentRect: { height } }])
      }
      observe = vi.fn()
      disconnect = disconnect
    },
  )
  const element = document.createElement('div')
  vi.spyOn(element, 'offsetHeight', 'get').mockReturnValue(120)
  const onHeight = vi.fn()
  const { result } = renderHook(() => useHeightObserver(onHeight))

  result.current(element)
  expect(onHeight).toHaveBeenLastCalledWith(120)
  resizeTo(300)
  expect(onHeight).toHaveBeenLastCalledWith(300)

  result.current(null)
  expect(disconnect).toHaveBeenCalledOnce()
})
