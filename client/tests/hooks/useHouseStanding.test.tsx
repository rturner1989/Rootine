import { act, renderHook } from '@testing-library/react'
import { type ReactNode, useEffect, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VisitProvider } from '../../src/context/VisitContext'
import { useHouseStanding } from '../../src/hooks/useHouseStanding'
import { useVisit } from '../../src/hooks/useVisit'

const { openDialogs } = vi.hoisted(() => ({ openDialogs: { addPlant: false, addSpace: false } }))
vi.mock('../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ isOpen: openDialogs.addPlant }) }))
vi.mock('../../src/hooks/useAddSpace', () => ({ useAddSpace: () => ({ isOpen: openDialogs.addSpace }) }))

type Options = Parameters<typeof useHouseStanding>[0]
const usual: Options = { isHouse: true, hasFailed: false, roomCount: 2, isRestoring: false }

// Signing in happens on another page, so the arrival is there before Home is.
function ArrivedFirst({ children }: { children: ReactNode }) {
  const { arrive } = useVisit()
  const [isIn, setIsIn] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as signing in is
  useEffect(() => {
    arrive()
    setIsIn(true)
  }, [])
  return isIn && children
}

type RenderSetup = { hasArrived?: boolean; isStrict?: boolean }

function renderStanding(initial: Partial<Options> = {}, { hasArrived = false, isStrict = false }: RenderSetup = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <VisitProvider>{hasArrived ? <ArrivedFirst>{children}</ArrivedFirst> : children}</VisitProvider>
  )
  const view = renderHook((options: Options) => ({ house: useHouseStanding(options), visit: useVisit() }), {
    initialProps: { ...usual, ...initial },
    wrapper,
    reactStrictMode: isStrict,
  })
  const show = (next: Partial<Options>) => view.rerender({ ...usual, ...next })
  return { show, current: () => view.result.current }
}

beforeEach(() => {
  openDialogs.addPlant = false
  openDialogs.addSpace = false
})

describe('useHouseStanding', () => {
  it('is simply open for someone who was already here', () => {
    const { show, current } = renderStanding({ roomCount: null })
    expect(current().house.standing).toBe('loading')

    show({})
    expect(current().house.standing).toBe('open')
  })

  it('stands shut and lit for an arrival until the lists are in, then opens once', () => {
    const { show, current } = renderStanding({ roomCount: null }, { hasArrived: true })
    expect(current().house).toMatchObject({ standing: 'shut-lit', isArrival: true })
    expect(current().visit).toMatchObject({ hasJustArrived: true, isHouseOpening: true })

    show({})
    expect(current().house.standing).toBe('opening')
    expect(current().visit).toMatchObject({ hasJustArrived: false, isHouseOpening: true })

    act(() => current().house.onOpened())
    expect(current().house).toMatchObject({ standing: 'open', isArrival: false })
    expect(current().visit.isHouseOpening).toBe(false)
  })

  it('opens for a first room, but not for a second', () => {
    const { show, current } = renderStanding({ roomCount: 0 })
    expect(current().house.standing).toBe('shut-lit')

    show({ roomCount: 1 })
    expect(current().house).toMatchObject({ standing: 'opening', isArrival: false })
    act(() => current().house.onOpened())

    show({ roomCount: 2 })
    expect(current().house.standing).toBe('open')
  })

  it('shuts when the last room goes, and opens again for the next first one', () => {
    const { show, current } = renderStanding({ roomCount: 1 })
    show({ roomCount: 0 })
    expect(current().house.standing).toBe('shut-lit')

    show({ roomCount: 1 })
    expect(current().house.standing).toBe('opening')
  })

  it.each([
    ['Add a space', () => (openDialogs.addSpace = true), {}],
    ['Add a plant', () => (openDialogs.addPlant = true), {}],
    ['the archived spaces', () => {}, { isRestoring: true }],
  ])('holds a first room back while %s is open', (_name, open, options) => {
    const { show, current } = renderStanding({ roomCount: 0 })
    open()
    show({ roomCount: 1, ...options })
    expect(current().house.standing).toBe('shut-lit')

    openDialogs.addPlant = false
    openDialogs.addSpace = false
    show({ roomCount: 1 })
    expect(current().house.standing).toBe('opening')
  })

  it('goes dark when Home fails, and still opens for the arrival once it has loaded', () => {
    const { show, current } = renderStanding({ roomCount: null }, { hasArrived: true })
    show({ roomCount: null, hasFailed: true })
    expect(current().house).toMatchObject({ standing: 'shut-unlit', isArrival: false })
    expect(current().visit.isHouseOpening).toBe(false)

    show({})
    expect(current().house.standing).toBe('opening')
  })

  it('spends the arrival on the Simple view, so a later visit to the house does not open', () => {
    const { show, current } = renderStanding({ isHouse: false }, { hasArrived: true })
    expect(current().visit).toMatchObject({ hasJustArrived: false, isHouseOpening: false })

    show({})
    expect(current().house.standing).toBe('open')
  })

  it('has nothing to open for an arrival with no rooms', () => {
    const { current } = renderStanding({ roomCount: 0 }, { hasArrived: true })

    expect(current().house).toMatchObject({ standing: 'shut-lit', isArrival: false })
    expect(current().visit.isHouseOpening).toBe(false)
  })

  it('opens under Strict Mode too, whose second mount must not spend the arrival twice', () => {
    const { current } = renderStanding({}, { hasArrived: true, isStrict: true })

    expect(current().house.standing).toBe('opening')
    expect(current().visit.isHouseOpening).toBe(true)
  })
})
