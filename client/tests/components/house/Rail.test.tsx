import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import { queryKeys } from '../../../src/api/queryKeys'
import Rail, { type RailProps } from '../../../src/components/house/Rail'
import { AddSpaceProvider } from '../../../src/context/AddSpaceContext'
import { useAddSpace } from '../../../src/hooks/useAddSpace'
import { housePlant, houseRoom } from '../../helpers/house'
import { spaceRecord } from '../../helpers/records'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const ROOMS = [
  houseRoom({ id: 1, name: 'Living Room', kind: 'living' }),
  houseRoom({ id: 2, name: 'Kitchen', kind: 'kitchen', plants: [housePlant(20)] }),
  houseRoom({ id: 3, name: 'Patio', kind: 'balcony', outdoor: true }),
]
const attic = spaceRecord({ id: 9, name: 'Attic', archived_at: '2026-05-01T00:00:00Z' })

function AddSpaceState() {
  return <p>{useAddSpace().isOpen ? 'Adding' : 'Not adding'}</p>
}

function renderRail(overrides: Partial<RailProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const props: RailProps = { rooms: ROOMS, openRoomId: 2, onStep: vi.fn(), onOpenArchived: vi.fn(), ...overrides }
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AddSpaceProvider>
        {children}
        <AddSpaceState />
      </AddSpaceProvider>
    </QueryClientProvider>
  )
  const { rerender } = render(<Rail {...props} />, { wrapper })
  return {
    props,
    update: (next: Partial<RailProps>) => rerender(<Rail {...props} {...next} />),
    setArchived: (spaces: (typeof attic)[]) =>
      act(async () => {
        client.setQueryData(queryKeys.spaces.list('archived'), spaces)
        // The query tells its readers a turn later.
        await new Promise((resolve) => setTimeout(resolve))
      }),
  }
}

const rail = () => screen.getByRole('navigation', { name: 'Rooms' })
const tile = (name: RegExp | string) => within(rail()).getByRole('button', { name })

beforeEach(() => {
  // Never answered: a test sets the archived spaces itself.
  vi.mocked(request)
    .mockReset()
    .mockReturnValue(new Promise(() => {}))
})

describe('Rail', () => {
  it('lists every room in the order given, after Add space, and marks the open one', () => {
    renderRail()
    const names = within(rail())
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(names).toEqual(['Add space', 'Living Room', 'Kitchen', 'Patio'])
    expect(tile(/^Kitchen/)).toHaveAttribute('aria-current', 'true')
    expect(within(rail()).getAllByRole('button', { current: true })).toHaveLength(1)
  })

  it('says what each room is like, and that one needs care', () => {
    renderRail()
    expect(tile(/^Living Room/)).toHaveAccessibleName('Living Room, 0 plants · Medium light · average humidity')
    expect(tile(/^Kitchen/)).toHaveAccessibleName('Kitchen, 1 plant · Medium light · average humidity, needs care')
  })

  it('shows each room by the picture of its kind', () => {
    renderRail()
    const pictures = within(rail())
      .getAllByRole('presentation')
      .map((picture) => picture.getAttribute('src')?.split('?')[0])
    expect(pictures).toEqual(['/plants/room-living.webp', '/plants/room-kitchen.webp', '/plants/room-balcony.webp'])
  })

  it('goes to a room, and opens Add a space', () => {
    const { props } = renderRail()
    fireEvent.click(tile(/^Patio/))
    expect(props.onStep).toHaveBeenCalledExactlyOnceWith(3)

    expect(screen.getByText('Not adding')).toBeInTheDocument()
    fireEvent.click(tile('Add space'))
    expect(screen.getByText('Adding')).toBeInTheDocument()
  })

  it('has Archived last, only while there are some, and opens them', async () => {
    const { props, setArchived } = renderRail()
    expect(screen.queryByText('Archived')).toBeNull()

    await setArchived([attic, { ...attic, id: 10 }])
    expect(within(rail()).getAllByRole('button').at(-1)).toHaveAccessibleName('2 archived spaces')
    fireEvent.click(tile('2 archived spaces'))
    expect(props.onOpenArchived).toHaveBeenCalledOnce()

    await setArchived([])
    await waitFor(() => expect(screen.queryByText('Archived')).toBeNull())
  })

  it('hands focus from Archived to Add space when the last one is restored', async () => {
    const { setArchived } = renderRail()
    await setArchived([attic])
    tile('1 archived space').focus()

    await setArchived([])
    expect(tile('Add space')).toHaveFocus()
  })

  it('and when a dialog gives focus back to Archived as it goes', async () => {
    const { setArchived } = renderRail()
    await setArchived([attic])
    const archived = tile('1 archived space')
    await setArchived([])
    act(() => archived.focus())

    expect(tile('Add space')).toHaveFocus()
  })

  it('brings the open room into sight by its own scroll alone', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    // The list shows 0 to 100; every tile stands 50 to 130.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.tagName === 'BUTTON' ? new DOMRect(0, 50, 70, 80) : new DOMRect(0, 0, 70, 100)
    })
    const { update } = renderRail()
    update({ openRoomId: 3 })
    const list = tile(/^Patio/).closest('ul')?.parentElement

    expect(list?.scrollTop).toBe(60)
    expect(scrollIntoView).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })
})
