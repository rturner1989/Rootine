import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useHouseSteps } from '../../src/hooks/useHouseSteps'
import { HOUSE_VIEW, type HouseView } from '../../src/utils/house/view'

const KITCHEN: HouseView = { kind: 'room', roomId: 4 }
const STUDY: HouseView = { kind: 'room', roomId: 5 }
const FERN: HouseView = { kind: 'plant', plantId: 2 }

type Shown = { view: HouseView; isHouse: boolean; hasDrawn: boolean; isReducedMotion: boolean }

function setup(overrides: Partial<Shown> = {}) {
  let shown: Shown = { view: HOUSE_VIEW, isHouse: true, hasDrawn: true, isReducedMotion: false, ...overrides }
  const { result, rerender } = renderHook((props: Shown) => useHouseSteps(props), { initialProps: shown })
  return {
    steps: result,
    update: (next: Partial<Shown>) => {
      shown = { ...shown, ...next }
      rerender(shown)
    },
  }
}

const wait = (milliseconds: number) => act(() => vi.advanceTimersByTime(milliseconds))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useHouseSteps', () => {
  it('opens a room in order: the display leaves, the drawing moves, the details arrive when it says so', () => {
    const { steps, update } = setup()
    expect(steps.current).toMatchObject({ isDisplayHidden: false, isHouseSettled: true })

    update({ view: KITCHEN })
    expect(steps.current.isDisplayHidden).toBe(true)
    expect(steps.current.stageView).toEqual(HOUSE_VIEW)
    wait(200)
    expect(steps.current.stageView).toEqual(KITCHEN)
    wait(2000)
    expect(steps.current.detailsView).toEqual(HOUSE_VIEW)

    act(() => steps.current.onRoomArrived(4))
    expect(steps.current.detailsView).toEqual(KITCHEN)
  })

  it('leaves the other way, and brings the display back only once the house is whole', () => {
    const { steps, update } = setup()
    update({ view: KITCHEN })
    wait(200)
    act(() => steps.current.onRoomArrived(4))

    update({ view: HOUSE_VIEW })
    expect(steps.current.detailsView).toEqual(HOUSE_VIEW)
    expect(steps.current.stageView).toEqual(KITCHEN)
    wait(200)
    expect(steps.current.stageView).toEqual(HOUSE_VIEW)
    expect(steps.current).toMatchObject({ isDisplayHidden: true, isHouseSettled: false })

    act(() => steps.current.onHouseWhole())
    expect(steps.current).toMatchObject({ isDisplayHidden: false, isHouseSettled: true })
  })

  it('turned back before the drawing was sent, sends it nowhere and brings the display straight back', () => {
    const { steps, update } = setup()
    update({ view: KITCHEN })
    wait(100)
    update({ view: HOUSE_VIEW })
    wait(1000)

    expect(steps.current.stageView).toEqual(HOUSE_VIEW)
    expect(steps.current).toMatchObject({ isDisplayHidden: false, isHouseSettled: true })
  })

  it('turned back while the drawing moves, shows no details and waits for the house', () => {
    const { steps, update } = setup()
    update({ view: KITCHEN })
    wait(300)
    update({ view: HOUSE_VIEW })
    wait(200)

    expect(steps.current.stageView).toEqual(HOUSE_VIEW)
    expect(steps.current.detailsView).toEqual(HOUSE_VIEW)
    expect(steps.current.isDisplayHidden).toBe(true)
  })

  it('takes one room to another with the display already away, and shows only the one that has arrived', () => {
    const { steps, update } = setup()
    update({ view: KITCHEN })
    wait(200)
    act(() => steps.current.onRoomArrived(4))

    update({ view: STUDY })
    expect(steps.current.detailsView).toEqual(HOUSE_VIEW)
    wait(0)
    expect(steps.current.stageView).toEqual(STUDY)
    act(() => steps.current.onRoomArrived(4))
    expect(steps.current.detailsView).toEqual(HOUSE_VIEW)
    act(() => steps.current.onRoomArrived(5))
    expect(steps.current.detailsView).toEqual(STUDY)
  })

  it('sends the drawing straight to the room of a load, before its first frame', () => {
    const { steps } = setup({ view: KITCHEN, hasDrawn: false })

    expect(steps.current.stageView).toEqual(KITCHEN)
    expect(steps.current.isDisplayHidden).toBe(true)
  })

  it('left before the first frame, brings the display straight back, as no drawing will report it', () => {
    const { steps, update } = setup({ view: KITCHEN, hasDrawn: false })
    update({ view: HOUSE_VIEW })

    expect(steps.current).toMatchObject({ stageView: HOUSE_VIEW, isDisplayHidden: false, isHouseSettled: true })
    update({ hasDrawn: true })
    wait(1000)
    expect(steps.current).toMatchObject({ isDisplayHidden: false, isHouseSettled: true })
  })

  it('brings a plant forward on its own clock, as no one reports it', () => {
    const { steps, update } = setup()
    update({ view: FERN })
    wait(200)
    expect(steps.current.stageView).toEqual(FERN)
    expect(steps.current.detailsView).toEqual(HOUSE_VIEW)
    wait(500)
    expect(steps.current.detailsView).toEqual(FERN)
  })

  it('holds nothing back under reduced motion', () => {
    const { steps, update } = setup({ isReducedMotion: true })
    update({ view: FERN })
    wait(0)

    expect(steps.current.stageView).toEqual(FERN)
    expect(steps.current.detailsView).toEqual(FERN)
  })

  it('starts over when the house is no longer there to report anything', () => {
    const { steps, update } = setup()
    update({ view: KITCHEN })
    wait(200)
    act(() => steps.current.onRoomArrived(4))
    update({ isHouse: false, view: HOUSE_VIEW })

    expect(steps.current).toMatchObject({ stageView: HOUSE_VIEW, isDisplayHidden: false, isHouseSettled: true })
  })
})
