import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import RoomLabel, { type RoomLabelProps } from '../../../src/components/house/RoomLabel'
import { AddPlantProvider } from '../../../src/context/AddPlantContext'
import SpaceActionsContext from '../../../src/context/SpaceActionsContext'
import { housePlant, houseRoom } from '../../helpers/house'
import { spaceRecord } from '../../helpers/records'
import { spaceActionsStub } from '../../helpers/spaceActions'

function renderLabel(overrides: Partial<RoomLabelProps> & Pick<RoomLabelProps, 'room'>) {
  const props: RoomLabelProps = {
    isMenuOpen: false,
    onOpen: vi.fn(),
    onFocus: vi.fn(),
    onPoint: vi.fn(),
    onBlur: vi.fn(),
    onMenuOpen: vi.fn(),
    onElement: vi.fn(),
    onAddPlantElement: vi.fn(),
    onNameElement: vi.fn(),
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
  it('shows the room as displayed with the plants that need care counted', () => {
    renderLabel({ room: houseRoom({ id: 4, name: 'Living Room', plants: [housePlant(1), housePlant(2)] }) })

    expect(screen.getByRole('button', { name: /^Open Living Room/ })).toHaveTextContent('Living Room · 2')
  })

  it('counts every plant that needs care, the ones not drawn included', () => {
    renderLabel({ room: houseRoom({ id: 4, name: 'Living Room', plants: [housePlant(1), housePlant(2)], moreDue: 3 }) })

    expect(screen.getByRole('button', { name: /^Open Living Room/ })).toHaveTextContent('Living Room · 5')
  })

  it('shows only the name of a room with nothing due', () => {
    renderLabel({ room: houseRoom({ id: 5, name: 'Study' }) })

    expect(screen.getByText('Study')).toBeInTheDocument()
    expect(screen.queryByText(/·/)).toBeNull()
  })

  it.each([
    [0, 'Open Study, 3 plants · outdoors'],
    [1, 'Open Study, 3 plants · outdoors, 1 needs care'],
    [2, 'Open Study, 3 plants · outdoors, 2 need care'],
  ])('says what a room is like, with %i needing care', (needCare, name) => {
    const space = spaceRecord({ id: 5, name: 'Study', category: 'outdoor' })
    renderLabel({ room: houseRoom({ id: 5, name: 'Study', space, plantCount: 3, needCare }) })

    expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })

  it('opens the room from its name and from "+n more"', () => {
    const { props } = renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen', moreDue: 3 }) })

    fireEvent.click(screen.getByRole('button', { name: /^Open Kitchen/ }))
    fireEvent.click(screen.getByRole('button', { name: '+3 more need care in Kitchen, open the room' }))
    expect(vi.mocked(props.onOpen).mock.calls).toEqual([[7], [7]])
  })

  it('carries its name, Add a plant, the space menu and "+n more", in that order, named for the room', () => {
    renderLabel({ room: houseRoom({ id: 4, name: 'Living Room', moreDue: 1 }) })

    const buttons = screen.getAllByRole('button')
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/^Open Living Room, /),
      'Add a plant to Living Room',
      'Living Room actions',
      '+1 more needs care in Living Room, open the room',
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

  it('counts the plants due beyond its places as "+n more", in the row and by itself at rest', () => {
    renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen', moreDue: 3 }) })

    const [inRow, alone] = screen.getAllByText('+3 more')
    expect(inRow).toHaveClass('invisible')
    expect(alone.closest('[data-stands-alone]')).toBe(screen.getByRole('button', { name: /^\+3 more/ }))
  })

  it('places its "+n more" when plants first go undrawn after it has mounted', () => {
    const { props, rerender } = renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen' }) })
    rerender(<RoomLabel {...props} room={houseRoom({ id: 7, name: 'Kitchen', moreDue: 2 })} />)

    const alone = screen.getByRole('button', { name: /^\+2 more/ })
    expect(alone.style.getPropertyValue('--more-x')).toMatch(/px$/)
  })

  it('has no "+n more" when every plant due is drawn', () => {
    renderLabel({ room: houseRoom({ id: 7, name: 'Kitchen' }) })
    expect(screen.queryByText(/more/)).toBeNull()
  })

  it('reports focus, and hands over its element, its name and its Add a plant button', () => {
    const { props, container, unmount } = renderLabel({ room: houseRoom({ id: 6, name: 'Hall' }) })
    expect(props.onElement).toHaveBeenCalledWith(6, container.querySelector('.house-room-label'))
    expect(props.onAddPlantElement).toHaveBeenCalledWith(6, screen.getByRole('button', { name: 'Add a plant to Hall' }))
    expect(props.onNameElement).toHaveBeenCalledWith(6, screen.getByRole('button', { name: /^Open Hall/ }))

    fireEvent.focus(screen.getByRole('button', { name: 'Add a plant to Hall' }))
    expect(props.onFocus).toHaveBeenCalledWith(6)
    fireEvent.pointerEnter(container.querySelector('.house-room-label') as Element)
    expect(props.onPoint).toHaveBeenCalledWith(6)

    unmount()
    expect(props.onElement).toHaveBeenLastCalledWith(6, null)
    expect(props.onAddPlantElement).toHaveBeenLastCalledWith(6, null)
    expect(props.onNameElement).toHaveBeenLastCalledWith(6, null)
  })

  it('lights its room for focus the keyboard moved to its name, not for focus put back there after the mouse', () => {
    const { props } = renderLabel({ room: houseRoom({ id: 6, name: 'Hall' }) })
    const name = screen.getByRole('button', { name: /^Open Hall/ })
    const isFocusVisible = vi.spyOn(name, 'matches').mockReturnValue(false)
    fireEvent.focus(name)
    expect(props.onFocus).not.toHaveBeenCalled()

    isFocusVisible.mockReturnValue(true)
    fireEvent.focus(name)
    expect(props.onFocus).toHaveBeenCalledWith(6)
  })
})
