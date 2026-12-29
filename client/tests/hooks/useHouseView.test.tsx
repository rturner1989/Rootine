import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import { type Location, MemoryRouter, type NavigateFunction, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { type HouseViewControl, useHouseView } from '../../src/hooks/useHouseView'
import type { DayRow } from '../../src/utils/home/nextFewDays'
import { plantRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const plants = [plantRecord({ id: 1 }), plantRecord({ id: 2, nickname: 'Fern' })]
// An Overdue row of six, one more than it shows, so its list has a plant in it.
const days: DayRow[] = [
  {
    key: 'overdue',
    label: 'Overdue',
    chips: [1, 1, 1, 1, 1, 2].map((id) => ({
      plant: plants[id - 1],
      care: ['water' as const],
      isLeftToRain: false,
      daysLate: 1,
    })),
  },
]

type Seen = { control: HouseViewControl; location: Location; navigate: NavigateFunction }
let seen: Seen

function Probe({ isReady }: { isReady: boolean }) {
  const control = useHouseView({ isReady, isPresent: true, plants, rooms: [], days })
  seen = { control, location: useLocation(), navigate: useNavigate() }
  return null
}

function setup(entries: string[], isReady = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui = (ready: boolean) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
        <Probe isReady={ready} />
      </MemoryRouter>
    </QueryClientProvider>
  )
  const { rerender } = render(ui(isReady))
  return { setReady: (ready: boolean) => rerender(ui(ready)) }
}

describe('useHouseView', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset().mockResolvedValue(plantRecord())
  })

  it('shows the house until the house is ready, whatever the address asks', () => {
    const { setReady } = setup(['/?plant_id=1'], false)

    expect(seen.control.view).toEqual({ kind: 'house' })
    expect(seen.control.wantedPlantId).toBe(1)

    setReady(true)
    expect(seen.control.view).toEqual({ kind: 'plant', plantId: 1 })
  })

  it('puts an opened plant in the address and drops the room it arrived at', () => {
    setup(['/?space_id=4'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))

    expect(seen.location.search).toBe('?plant_id=2')
    expect(seen.control.view).toEqual({ kind: 'plant', plantId: 2 })
  })

  it('goes back through the history when closing a view opened here', () => {
    setup(['/?space_id=4'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.closeView())

    expect(seen.location.search).toBe('?space_id=4')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('replaces a view that came from the address with the house', () => {
    setup(['/?space_id=4', '/?plant_id=1'])

    act(() => seen.control.closeView())

    expect(seen.location.search).toBe('')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('replaces an address naming a plant that is not there, once ready', () => {
    const { setReady } = setup(['/?plant_id=99'], false)
    expect(seen.location.search).toBe('?plant_id=99')

    setReady(true)
    expect(seen.location.search).toBe('')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('names the plant a view was closed on, and forgets it on the next open', () => {
    setup(['/'])
    expect(seen.control.returnPlantId).toBeNull()

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.closeView())
    expect(seen.control.returnPlantId).toBe(2)

    act(() => seen.control.openView({ kind: 'plant', plantId: 1 }))
    expect(seen.control.returnPlantId).toBeNull()
  })

  it('fetches the page of a plant it opens ahead', () => {
    setup(['/'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    expect(request).toHaveBeenCalledWith('/api/v1/plants/2', expect.anything())
  })

  it('goes back only over entries it pushed, so a reloaded list closes in place', () => {
    setup(['/?view=house&more=day-overdue'])
    expect(seen.control.view).toEqual({ kind: 'list', list: { kind: 'day', row: 'overdue' } })

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    expect(seen.location.search).toBe('?view=house&plant_id=2')
    act(() => seen.control.closeView())
    expect(seen.location.search).toBe('?view=house&more=day-overdue')

    act(() => seen.control.closeView())
    expect(seen.location.search).toBe('?view=house')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('replaces the address on a second close of the same view, rather than going back twice', () => {
    setup(['/elsewhere', '/?view=house'])
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    const closeTwice = seen.control.closeView

    act(() => closeTwice())
    act(() => closeTwice())
    expect(seen.location.pathname).toBe('/')
    expect(seen.location.search).toBe('?view=house')
  })

  it('goes back again from a view reached by Forward after it was closed', () => {
    setup(['/elsewhere', '/?view=house'])
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.closeView())
    act(() => seen.navigate(1))
    expect(seen.location.search).toBe('?view=house&plant_id=2')

    act(() => seen.control.closeView())
    expect(seen.location.search).toBe('?view=house')
    act(() => seen.navigate(1))
    expect(seen.location.search).toBe('?view=house&plant_id=2')
  })
})
