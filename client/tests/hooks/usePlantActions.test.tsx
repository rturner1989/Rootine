import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import PlantActionsContext, { type PlantActions } from '../../src/context/PlantActionsContext'
import { usePlantActions } from '../../src/hooks/usePlantActions'

describe('usePlantActions', () => {
  it('gives the actions of the provider above it', () => {
    const plantActions: PlantActions = { editPlant: vi.fn(), deletePlant: vi.fn(), listenForMoves: vi.fn() }
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PlantActionsContext.Provider value={plantActions}>{children}</PlantActionsContext.Provider>
    )
    expect(renderHook(() => usePlantActions(), { wrapper }).result.current).toBe(plantActions)
  })

  it('names the provider it needs when there is none', () => {
    expect(() => renderHook(() => usePlantActions())).toThrow(
      'usePlantActions must be used inside a <PlantActionsProvider>',
    )
  })
})
