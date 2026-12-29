import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import SpaceActionsContext from '../../src/context/SpaceActionsContext'
import { useSpaceActions } from '../../src/hooks/useSpaceActions'
import { spaceActionsStub } from '../helpers/spaceActions'

describe('useSpaceActions', () => {
  it('gives the actions of the provider above it', () => {
    const spaceActions = spaceActionsStub()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <SpaceActionsContext.Provider value={spaceActions}>{children}</SpaceActionsContext.Provider>
    )
    expect(renderHook(() => useSpaceActions(), { wrapper }).result.current).toBe(spaceActions)
  })

  it('names the provider it needs when there is none', () => {
    expect(() => renderHook(() => useSpaceActions())).toThrow(
      'useSpaceActions must be used inside a <SpaceActionsProvider>',
    )
  })
})
