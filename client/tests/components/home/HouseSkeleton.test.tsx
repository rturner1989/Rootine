import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import HouseSkeleton from '../../../src/components/home/HouseSkeleton'

describe('HouseSkeleton', () => {
  it('draws four bare rooms, one after another, hidden from assistive tech', () => {
    const { container } = render(<HouseSkeleton.Rooms />)
    const rooms = [...container.querySelectorAll<SVGElement>('.bare-room')]

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(rooms.map((room) => room.style.animationDelay)).toEqual(['0ms', '90ms', '180ms', '270ms'])
  })

  it("keeps the headline's space without showing it for someone arriving", () => {
    const { container, rerender } = render(<HouseSkeleton.Headline isBlank />)
    expect(container.firstElementChild).toHaveClass('invisible')

    rerender(<HouseSkeleton.Headline isBlank={false} />)
    expect(container.firstElementChild).not.toHaveClass('invisible')
  })

  it.each([
    ['the cards', HouseSkeleton.Cards],
    ["a room's details", HouseSkeleton.RoomDetails],
  ])('exposes no text while %s load', (_what, Loading) => {
    const { container } = render(<Loading />)

    expect(container).toHaveTextContent('')
    expect(container.querySelectorAll('.skeleton-shimmer').length).toBeGreaterThan(0)
  })
})
