import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useWizardSteps } from '../../src/hooks/useWizardSteps'

describe('useWizardSteps', () => {
  it('walks forward to the last step and stops there', () => {
    const { result } = renderHook(() => useWizardSteps(3))

    act(() => result.current.goNext())
    act(() => result.current.goNext())
    expect(result.current.stepIndex).toBe(2)
    expect(result.current.isLast).toBe(true)

    act(() => result.current.goNext())
    expect(result.current.stepIndex).toBe(2)
  })

  it('never goes back past the first step', () => {
    const { result } = renderHook(() => useWizardSteps(3))
    act(() => result.current.goBack())
    expect(result.current.stepIndex).toBe(0)
  })

  it('resets to the first step', () => {
    const { result } = renderHook(() => useWizardSteps(3))
    act(() => result.current.goNext())
    act(() => result.current.reset())
    expect(result.current.stepIndex).toBe(0)
    expect(result.current.isLast).toBe(false)
  })
})
