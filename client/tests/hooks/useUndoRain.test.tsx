import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import UndoRainContext from '../../src/context/UndoRainContext'
import { useUndoRain } from '../../src/hooks/useUndoRain'

describe('useUndoRain', () => {
  it('gives the action of the provider above it', () => {
    const undoRain = { askToUndoRain: vi.fn() }
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UndoRainContext.Provider value={undoRain}>{children}</UndoRainContext.Provider>
    )
    expect(renderHook(() => useUndoRain(), { wrapper }).result.current).toBe(undoRain)
  })

  it('names the provider it needs when there is none', () => {
    expect(() => renderHook(() => useUndoRain())).toThrow('useUndoRain must be used inside an <UndoRainProvider>')
  })
})
