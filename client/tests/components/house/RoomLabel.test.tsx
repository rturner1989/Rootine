import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RoomLabel from '../../../src/components/house/RoomLabel'
import { housePlant, houseRoom } from '../../helpers/house'

describe('RoomLabel', () => {
  it('shows the room as displayed with the plants drawn counted, hidden from screen readers', () => {
    const room = houseRoom({ id: 4, name: 'Living Room', plants: [housePlant(1), housePlant(2)] })
    const { container } = render(<RoomLabel room={room} />)

    expect(screen.getByText('Living Room · 2')).toBeInTheDocument()
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    expect(container.firstElementChild).toHaveAttribute('data-room-label', '4')
  })

  it('shows only the name of a room with nothing due', () => {
    render(<RoomLabel room={houseRoom({ id: 5, name: 'Study' })} />)
    expect(screen.getByText('Study')).toBeInTheDocument()
    expect(screen.queryByText(/·/)).toBeNull()
  })
})
