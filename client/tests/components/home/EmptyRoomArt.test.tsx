import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import EmptyRoomArt from '../../../src/components/home/EmptyRoomArt'

describe('EmptyRoomArt', () => {
  it('draws walls and a window indoors, and a sky outdoors, hidden from screen readers', () => {
    const { container, rerender } = render(<EmptyRoomArt isOutdoor={false} />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('circle')).not.toBeInTheDocument()
    expect(container.querySelector('.fill-mint')).toBeInTheDocument()

    rerender(<EmptyRoomArt isOutdoor />)
    expect(container.querySelector('circle')).toBeInTheDocument()
    expect(container.querySelector('.fill-mint')).not.toBeInTheDocument()
  })
})
