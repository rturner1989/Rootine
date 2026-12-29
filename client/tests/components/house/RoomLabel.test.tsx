import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import RoomLabel, { type RoomLabelProps } from '../../../src/components/house/RoomLabel'
import { AddPlantProvider } from '../../../src/context/AddPlantContext'
import SpaceActionsContext from '../../../src/context/SpaceActionsContext'
import { housePlant, houseRoom } from '../../helpers/house'
import { spaceActionsStub } from '../../helpers/spaceActions'

function renderLabel(overrides: Partial<RoomLabelProps> & Pick<RoomLabelProps, 'room'>) {
  const props: RoomLabelProps = {
    isMenuOpen: false,
    onFocus: vi.fn(),
    onPoint: vi.fn(),
    onBlur: vi.fn(),
    onMenuOpen: vi.fn(),
    onElement: vi.fn(),
    onAddPlantElement: vi.fn(),
    ...overrides,
  }
  const spaceActions = spaceActionsStub()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>
      <SpaceActionsContext.Provider value={spaceActions}>
        <AddPlantProvider>{children}</AddPlantProvider>
      </SpaceActionsContext.Provider>
    </MemoryRouter>
  )
  const view = render(<RoomLabel {...props} />, { wrapper })
  return { ...view, props, spaceActions }
}

describe('RoomLabel', () => {
  it('shows the room as displayed with the plants drawn counted, the words hidden from screen readers', () => {
    renderLabel({ room: houseRoom({ id: 4, name: 'Living Room', plants: [housePlant(1), housePlant(2)] }) })

    const badge = screen.getByText('Living Room').closest('[aria-hidden="true"]')
    expect(badge).toHaveTextContent('Living Room · 2')
  })

  it('counts every plant that needs care, the ones not drawn included', () => {
    renderLabel({ room: houseRoom({ id: 4, name: 'Living Room', plants: [housePlant(1), housePlant(2)], moreDue: 3 }) })

    expect(screen.getByText('Living Room').closest('[aria-hidden="true"]')).toHaveTextContent('Living Room · 5')
  })

  it('shows only the name of a room with nothing due', () => {
    renderLabel({ room: houseRoom({ id: 5, name: 'Study' }) })

    expect(screen.getByText('Study')).toBeInTheDocument()
    expect(screen.queryByText(/·/)).toBeNull()
  })

  it('carries Add a plant and the space menu, in that order, named for the room', () => {
    renderLabel({ room: houseRoom({ id: 4, name: 'Living Room' }) })

    const buttons = screen.getAllByRole('button')
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Add a plant to Living Room',
      'Living Room actions',
    ])
  })

  it('opens Edit space, Archive space and Delete space from its menu, and says when the menu opens', () => {
    const room = houseRoom({ id: 4, name: 'Living Room' })
    const { props, spaceActions } = renderLabel({ room })

    fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit space',
      'Archive space',
      'Delete space',
    ])
    expect(props.onMenuOpen).toHaveBeenLastCalledWith(4, true)

    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive space' }))
    expect(spaceActions.archiveSpace).toHaveBeenCalledWith(room.space)
    expect(props.onMenuOpen).toHaveBeenLastCalledWith(4, false)
  })

  it('counts the plants due beyond its places as "+n more", in the row and by itself at rest, never a link', () => {
    renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen', moreDue: 3 }) })

    const [inRow, alone] = screen.getAllByText('+3 more')
    expect(inRow).not.toHaveAttribute('data-stands-alone')
    expect(alone).toHaveAttribute('data-stands-alone')
    for (const more of [inRow, alone]) expect(more).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('places its "+n more" when plants first go undrawn after it has mounted', () => {
    const { props, rerender } = renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen' }) })
    rerender(<RoomLabel {...props} room={houseRoom({ id: 7, name: 'Kitchen', moreDue: 2 })} />)

    const alone = screen.getAllByText('+2 more').find((pill) => pill.hasAttribute('data-stands-alone'))
    expect(alone?.style.getPropertyValue('--more-x')).toMatch(/px$/)
  })

  it('has no "+n more" when every plant due is drawn', () => {
    renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen' }) })
    expect(screen.queryByText(/more/)).toBeNull()
  })

  it('reports focus, and hands over its element and its Add a plant button', () => {
    const { props, container, unmount } = renderLabel({ room: houseRoom({ id: 6, name: 'Hall' }) })
    expect(props.onElement).toHaveBeenCalledWith(6, container.querySelector('.house-room-label'))
    expect(props.onAddPlantElement).toHaveBeenCalledWith(6, screen.getByRole('button', { name: 'Add a plant to Hall' }))

    fireEvent.focus(screen.getByRole('button', { name: 'Add a plant to Hall' }))
    expect(props.onFocus).toHaveBeenCalledWith(6)
    fireEvent.pointerEnter(container.querySelector('.house-room-label') as Element)
    expect(props.onPoint).toHaveBeenCalledWith(6)

    unmount()
    expect(props.onElement).toHaveBeenLastCalledWith(6, null)
    expect(props.onAddPlantElement).toHaveBeenLastCalledWith(6, null)
  })
})
