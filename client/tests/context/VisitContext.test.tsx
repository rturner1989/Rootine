import { act, render, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { type Visit, VisitProvider } from '../../src/context/VisitContext'
import { useVisit } from '../../src/hooks/useVisit'

const flags = ({ hasJustArrived, isHouseOpening }: Visit) => ({ hasJustArrived, isHouseOpening })

describe('VisitProvider', () => {
  it('starts with nobody arriving, as after a reload', () => {
    const { result } = renderHook(useVisit, { wrapper: VisitProvider })

    expect(flags(result.current)).toEqual({ hasJustArrived: false, isHouseOpening: false })
  })

  it('keeps an arrival until Home has shown, and the opening until the house has opened', () => {
    const { result } = renderHook(useVisit, { wrapper: VisitProvider })

    act(() => result.current.arrive())
    expect(flags(result.current)).toEqual({ hasJustArrived: true, isHouseOpening: true })
    act(() => result.current.spendArrival())
    expect(flags(result.current)).toEqual({ hasJustArrived: false, isHouseOpening: true })
    act(() => result.current.setHouseOpening(false))
    expect(flags(result.current)).toEqual({ hasJustArrived: false, isHouseOpening: false })
  })

  it('forgets both when the account goes', () => {
    const { result } = renderHook(useVisit, { wrapper: VisitProvider })
    act(() => result.current.arrive())

    act(() => result.current.forget())
    expect(flags(result.current)).toEqual({ hasJustArrived: false, isHouseOpening: false })
  })

  it('keeps why the house failed until it is restored, through every try', () => {
    const { result } = renderHook(useVisit, { wrapper: VisitProvider })
    const trouble = () => [result.current.houseFailure, result.current.isTryingHouse]

    act(() => result.current.tryHouse())
    expect(trouble()).toEqual([null, false])
    act(() => result.current.failHouse('lost'))
    expect(trouble()).toEqual(['lost', false])
    act(() => result.current.tryHouse())
    expect(trouble()).toEqual(['lost', true])
    act(() => result.current.failHouse('not-loaded'))
    expect(trouble()).toEqual(['not-loaded', false])
    act(() => result.current.tryHouse())
    act(() => result.current.restoreHouse())
    expect(trouble()).toEqual([null, false])
  })

  it('forgets a failure with the account, a try included', () => {
    const { result } = renderHook(useVisit, { wrapper: VisitProvider })
    act(() => result.current.failHouse('no-3d'))
    act(() => result.current.tryHouse())

    act(() => result.current.forget())
    expect([result.current.houseFailure, result.current.isTryingHouse]).toEqual([null, false])
  })

  it('holds its value still while the page around it re-renders', () => {
    const seen = new Set<Visit>()
    function Reader() {
      seen.add(useVisit())
      return null
    }
    const tree = (label: string) => (
      <VisitProvider>
        <p>{label}</p>
        <Reader />
      </VisitProvider>
    )
    const { rerender } = render(tree('before'))
    rerender(tree('after'))

    expect(seen.size).toBe(1)
  })
})

describe('useVisit', () => {
  it('says so when it is used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => renderHook(useVisit)).toThrow('useVisit must be used inside a <VisitProvider>')
    vi.restoreAllMocks()
  })
})
