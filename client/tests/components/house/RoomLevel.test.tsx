import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import RoomLevel from '../../../src/components/house/RoomLevel'
import { AddSpaceProvider } from '../../../src/context/AddSpaceContext'
import type { HouseRoom } from '../../../src/utils/house/rooms'
import { keepNewest } from '../../../src/utils/keepElement'
import { houseRoom } from '../../helpers/house'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const ROOMS = [
  houseRoom({ id: 1, name: 'Living Room' }),
  houseRoom({ id: 2, name: 'Kitchen' }),
  houseRoom({ id: 3, name: 'Study' }),
]

const onStep = vi.fn()
const onLeave = vi.fn()

function Home({ openRoomId, rooms = ROOMS }: { openRoomId: number; rooms?: HouseRoom[] }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const name = rooms.find((room) => room.id === openRoomId)?.name
  return (
    <RoomLevel
      rooms={rooms}
      openRoomId={openRoomId}
      headingRef={headingRef}
      takesFocus
      onStep={onStep}
      onLeave={onLeave}
      onOpenArchived={vi.fn()}
    >
      <h1 ref={(heading: HTMLHeadingElement | null) => keepNewest(headingRef, heading)} tabIndex={-1}>
        {name}
      </h1>
      <button type="button">Water in {name}</button>
    </RoomLevel>
  )
}

function renderLevel(openRoomId: number) {
  const client = new QueryClient()
  const ui = (props: { openRoomId: number; rooms?: HouseRoom[] }) => (
    <QueryClientProvider client={client}>
      <AddSpaceProvider>
        <Home {...props} />
      </AddSpaceProvider>
    </QueryClientProvider>
  )
  const { rerender, container } = render(ui({ openRoomId }))
  return {
    update: (props: { openRoomId: number; rooms?: HouseRoom[] }) => rerender(ui(props)),
    announced: () => container.querySelector('[aria-live]')?.textContent,
  }
}

const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  vi.mocked(request).mockReset().mockResolvedValue([])
  onStep.mockClear()
  onLeave.mockClear()
})

describe('RoomLevel', () => {
  it("shows the open room's details in a region named for it, with focus on the way back", () => {
    renderLevel(2)
    expect(screen.getByRole('region', { name: 'Kitchen' })).toHaveTextContent('Water in Kitchen')
    expect(button('Back to the house')).toHaveFocus()
    expect(screen.getByText('Room 2 of 3')).toBeInTheDocument()

    fireEvent.click(button('Back to the house'))
    expect(onLeave).toHaveBeenCalledOnce()
  })

  it('steps to the room before and the one after', () => {
    renderLevel(2)
    fireEvent.click(button('Previous room'))
    fireEvent.click(button('Next room'))
    expect(onStep.mock.calls).toEqual([[1], [3]])
  })

  it('says each room stepped to, and nothing on opening or as the count changes', () => {
    const { update, announced } = renderLevel(2)
    expect(announced()).toBe('')

    update({ openRoomId: 2, rooms: ROOMS.slice(0, 2) })
    expect(announced()).toBe('')

    update({ openRoomId: 3 })
    expect(announced()).toBe('Study, room 3 of 3')
    update({ openRoomId: 3, rooms: ROOMS.slice(1) })
    expect(announced()).toBe('Study, room 3 of 3')
  })

  it('keeps focus on what was pressed while the rooms change beside it', () => {
    const { update } = renderLevel(1)
    act(() => button('Next room').focus())
    update({ openRoomId: 2 })
    expect(button('Next room')).toHaveFocus()
  })

  it("moves focus from the details that left to the new room's name", () => {
    const { update } = renderLevel(1)
    act(() => button('Water in Living Room').focus())
    update({ openRoomId: 2 })
    expect(screen.getByRole('heading', { name: 'Kitchen' })).toHaveFocus()
  })
})
