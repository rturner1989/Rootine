import { fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLevelWheel } from '../../src/hooks/useLevelWheel'

const onTurn = vi.fn()

function House({ isHouse = true, hasDialog = false }) {
  const regionRef = useRef<HTMLDivElement>(null)
  useLevelWheel(regionRef, isHouse, onTurn)
  return (
    <>
      <p>Cards</p>
      <div ref={regionRef}>
        <p>Drawing</p>
      </div>
      {hasDialog && <div role="dialog" aria-modal="true" aria-label="Search" />}
    </>
  )
}

// Whether the page was left to take the event.
const wheel = (init: WheelEventInit, on = 'Drawing') => fireEvent.wheel(screen.getByText(on), init)

beforeEach(() => onTurn.mockClear())

describe('useLevelWheel', () => {
  it('steps once for a push, and keeps the page still from its first event', () => {
    render(<House />)
    const wasLeft = [1, 40, 30, 20].map((deltaY) => wheel({ deltaY }))

    expect(onTurn.mock.calls).toEqual([[1]])
    expect(wasLeft).toEqual([false, false, false, false])
  })

  it('goes back for a push up', () => {
    render(<House />)
    wheel({ deltaY: -40 })
    expect(onTurn.mock.calls).toEqual([[-1]])
  })

  it.each([
    ['a pinch, or Ctrl held to zoom', { deltaY: 40, ctrlKey: true }],
    ['⌘ held', { deltaY: 40, metaKey: true }],
    ['a turn sideways', { deltaX: 40, deltaY: 5 }],
  ])('leaves %s to the browser', (_case, init) => {
    render(<House />)
    expect(wheel(init)).toBe(true)
    expect(onTurn).not.toHaveBeenCalled()
  })

  it('counts a wheel that turns in lines as the pixels they are', () => {
    render(<House />)
    wheel({ deltaY: 1, deltaMode: WheelEvent.DOM_DELTA_LINE })
    expect(onTurn.mock.calls).toEqual([[1]])
  })

  it.each([
    ['outside the region', {}, 'Cards'],
    ['with a dialog open over it', { hasDialog: true }, 'Drawing'],
    ['with the Simple view showing', { isHouse: false }, 'Drawing'],
  ])('hears nothing %s', (_case, props, on) => {
    render(<House {...props} />)
    expect(wheel({ deltaY: 40 }, on)).toBe(true)
    expect(onTurn).not.toHaveBeenCalled()
  })

  it('starts to listen when the house takes the place of the list', () => {
    const { rerender } = render(<House isHouse={false} />)
    rerender(<House />)
    wheel({ deltaY: 40 })
    expect(onTurn).toHaveBeenCalledOnce()
  })
})
