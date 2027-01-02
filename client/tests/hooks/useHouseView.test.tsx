import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import {
  type InitialEntry,
  type Location,
  MemoryRouter,
  type NavigateFunction,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { type HouseViewControl, useHouseView } from '../../src/hooks/useHouseView'
import { FROM_HOUSE } from '../../src/utils/house/view'
import { plantRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const plants = [plantRecord({ id: 1 }), plantRecord({ id: 2, nickname: 'Fern' })]

const KITCHEN = 4
const STUDY = 5
const atRoom = (roomId: number) => ({ kind: 'room', roomId }) as const

type House = { isHouse: boolean; hasDrawn: boolean; isPresent: boolean; roomIds: number[] | null }
const DRAWN: House = { isHouse: true, hasDrawn: true, isPresent: true, roomIds: [KITCHEN, STUDY] }

type Seen = { control: HouseViewControl; location: Location; navigate: NavigateFunction }
const seen = {} as Seen

function Home({ house }: { house: House }) {
  seen.control = useHouseView({ ...house, plants })
  return null
}

function Around() {
  seen.location = useLocation()
  seen.navigate = useNavigate()
  return null
}

function setup(entries: InitialEntry[], overrides: Partial<House> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  let house = { ...DRAWN, ...overrides }
  const ui = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
        <Around />
        <Routes>
          <Route element={<Home house={house} />}>
            <Route index element={null} />
            <Route path="spaces/:id" element={null} />
            <Route path="plants/:id/summary" element={null} />
          </Route>
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
  const { rerender } = render(ui())
  return {
    update: (next: Partial<House>) => {
      house = { ...house, ...next }
      rerender(ui())
    },
  }
}

const go = (to: string | number) => act(() => (typeof to === 'number' ? seen.navigate(to) : seen.navigate(to)))
const open = (view: Parameters<HouseViewControl['openView']>[0]) => act(() => seen.control.openView(view))
const close = () => act(() => seen.control.closeView())

describe('useHouseView', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset().mockResolvedValue(plantRecord())
    document.body.innerHTML = ''
  })

  it('shows a plant only once the house has drawn, and says meanwhile what was asked', () => {
    const { update } = setup(['/plants/1/summary'], { hasDrawn: false })

    expect(seen.control.view).toEqual({ kind: 'house' })
    expect(seen.control.asked).toEqual({ kind: 'plant', plantId: 1 })

    update({ hasDrawn: true })
    expect(seen.control.view).toEqual({ kind: 'plant', plantId: 1 })
  })

  it("puts an opened plant in the address in the room's place", () => {
    setup(['/spaces/4'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))

    expect(seen.location.pathname).toBe('/plants/2/summary')
    expect(seen.control.view).toEqual({ kind: 'plant', plantId: 2 })
  })

  it('goes back through the history when closing a view opened here', () => {
    setup(['/spaces/4'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.closeView())

    expect(seen.location.pathname).toBe('/spaces/4')
    expect(seen.control.view).toEqual(atRoom(KITCHEN))
  })

  it('replaces a view that came from the address with the house', () => {
    setup(['/spaces/4', '/plants/1/summary'])

    act(() => seen.control.closeView())

    expect(seen.location.pathname).toBe('/')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('replaces an address naming a plant that is not there, once ready', () => {
    const { update } = setup(['/plants/99/summary'], { hasDrawn: false })
    expect(seen.location.pathname).toBe('/plants/99/summary')

    update({ hasDrawn: true })
    expect(seen.location.pathname).toBe('/')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('fetches the page of a plant it opens ahead', () => {
    setup(['/'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    expect(request).toHaveBeenCalledWith('/api/v1/plants/2', expect.anything())
  })

  it('goes back only over entries it pushed, so a reloaded view closes in place', () => {
    setup(['/elsewhere', '/plants/2/summary'])
    expect(seen.control.view).toEqual({ kind: 'plant', plantId: 2 })

    act(() => seen.control.closeView())
    expect(seen.location.pathname).toBe('/')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('does nothing on a second close of the same view, rather than going back twice', () => {
    setup(['/elsewhere', '/'])
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    const closeTwice = seen.control.closeView

    act(() => closeTwice())
    act(() => closeTwice())
    expect(seen.location.pathname).toBe('/')
  })

  it('goes back again from a view reached by Forward after it was closed', () => {
    setup(['/elsewhere', '/'])
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.closeView())
    act(() => seen.navigate(1))
    expect(seen.location.pathname).toBe('/plants/2/summary')

    act(() => seen.control.closeView())
    expect(seen.location.pathname).toBe('/')
    act(() => seen.navigate(1))
    expect(seen.location.pathname).toBe('/plants/2/summary')
  })

  it('opens once when pressed again before the house has drawn', () => {
    const { update } = setup(['/elsewhere', '/'], { hasDrawn: false })

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    update({ hasDrawn: true })
    act(() => seen.control.closeView())

    expect(seen.location.pathname).toBe('/')
    act(() => seen.navigate(-1))
    expect(seen.location.pathname).toBe('/elsewhere')
  })

  it.each([
    ['/spaces/kitchen', '/'],
    ['/plants/fern/summary', '/'],
    ['/spaces/4/', '/spaces/4'],
    ['/plants/2/summary/', '/plants/2/summary'],
  ])('tidies %s to %s in place, its mark kept', (address, tidied) => {
    setup(['/elsewhere', { pathname: address, state: FROM_HOUSE }])
    expect(seen.location.pathname).toBe(tidied)
    expect(seen.location.state).toEqual(FROM_HOUSE)

    go(-1)
    expect(seen.location.pathname).toBe('/elsewhere')
  })

  it("keeps the view it had while Home slides out, and leaves the next page's address alone", () => {
    const { update } = setup(['/spaces/4'])
    update({ isPresent: false })
    go('/plants/99/summary')

    expect(seen.control.view).toEqual(atRoom(KITCHEN))
    expect(seen.location.pathname).toBe('/plants/99/summary')
  })

  describe('what opened it', () => {
    it('is the control that had focus', () => {
      const opener = document.body.appendChild(document.createElement('button'))
      setup(['/'])
      opener.focus()
      open(atRoom(KITCHEN))

      expect(seen.control.openerRef.current).toBe(opener)
    })

    it.each(['body', 'main'])('is nothing for a click in the drawing, which leaves focus on %s', (place) => {
      const main = document.body.appendChild(document.createElement('main'))
      main.tabIndex = -1
      if (place === 'main') main.focus()
      setup(['/'])
      open({ kind: 'plant', plantId: 2 })

      expect(seen.control.openerRef.current).toBeNull()
    })
  })

  describe('a room', () => {
    it('shows from its address as soon as the rooms are known, before anything is drawn', () => {
      const { update } = setup(['/spaces/4'], { hasDrawn: false, roomIds: null })
      expect(seen.control.view).toEqual({ kind: 'house' })
      expect(seen.control.asked).toEqual(atRoom(KITCHEN))

      update({ roomIds: [KITCHEN] })
      expect(seen.control.view).toEqual(atRoom(KITCHEN))
    })

    it('opens with one entry marked as from the house, and closes by going back over it', () => {
      setup(['/elsewhere', '/'])
      open(atRoom(KITCHEN))
      expect(seen.location.pathname).toBe('/spaces/4')
      expect(seen.location.state).toEqual(FROM_HOUSE)

      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')
      go(1)
      expect(seen.location.pathname).toBe('/spaces/4')
    })

    it('keeps its mark through Forward, so leaving again still goes back', () => {
      setup(['/elsewhere', '/'])
      open(atRoom(KITCHEN))
      close()
      go(1)
      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')

      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('reached from search with the house showing is marked too, in place', () => {
      setup(['/elsewhere', '/'])
      go('/spaces/4')
      expect(seen.location.state).toEqual(FROM_HOUSE)

      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')
      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('reached from a quick look is not marked, and closes to the house in place', () => {
      setup(['/'])
      open({ kind: 'plant', plantId: 2 })
      go('/spaces/4')
      expect(seen.location.state).toBeNull()

      close()
      expect(seen.location.pathname).toBe('/')
      go(-1)
      expect(seen.location.pathname).toBe('/plants/2/summary')
    })

    it("reached from a plant's page is not marked, so the back chip gives the house and not that page", () => {
      setup(['/'])
      open(atRoom(KITCHEN))
      go('/plants/1')
      go('/spaces/4')
      expect(seen.location.state).toBeNull()

      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')
      go(-1)
      expect(seen.location.pathname).toBe('/plants/1')
    })

    it("is still from the house after a trip to a plant's page and Back", () => {
      setup(['/elsewhere', '/'])
      open(atRoom(KITCHEN))
      go('/plants/1')
      go(-1)
      expect(seen.control.view).toEqual(atRoom(KITCHEN))

      close()
      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('from a reload closes in place, never leading out of Home', () => {
      setup(['/elsewhere', '/spaces/4'])
      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')

      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('that is not on the house is dropped from the address, once the rooms are known', () => {
      const { update } = setup(['/spaces/99'], { roomIds: null })
      expect(seen.location.pathname).toBe('/spaces/99')

      update({ roomIds: [KITCHEN] })
      expect(seen.location.pathname).toBe('/')
      expect(seen.control.view).toEqual({ kind: 'house' })
    })

    it('that goes while it is open is left once, as the back chip would, with no opener to return to', () => {
      const opener = document.body.appendChild(document.createElement('button'))
      const { update } = setup(['/elsewhere', '/'])
      opener.focus()
      open(atRoom(KITCHEN))

      update({ roomIds: [STUDY] })
      expect(seen.location.pathname + seen.location.search).toBe('/')
      expect(seen.control.openerRef.current).toBeNull()
      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('entered by the wheel or a key opens as a press does, with no opener to return to', () => {
      setup(['/elsewhere', '/'])
      document.body.appendChild(document.createElement('button')).focus()
      act(() => seen.control.enter(KITCHEN))
      expect(seen.location.state).toEqual(FROM_HOUSE)
      expect(seen.control.openerRef.current).toBeNull()

      close()
      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('stepped to from another takes its entry and its mark, so one Back ends the walk', () => {
      const opener = document.body.appendChild(document.createElement('button'))
      setup(['/elsewhere', '/'])
      opener.focus()
      open(atRoom(KITCHEN))
      act(() => seen.control.stepTo(STUDY))
      expect(seen.control.view).toEqual(atRoom(STUDY))
      expect(seen.location.state).toEqual(FROM_HOUSE)
      expect(seen.control.openerRef.current).toBeNull()

      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')
      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('stepped to from one that a reload opened still closes in place', () => {
      setup(['/elsewhere', '/spaces/4'])
      act(() => seen.control.stepTo(STUDY))
      expect(seen.location.state).toBeNull()

      close()
      expect(seen.location.pathname + seen.location.search).toBe('/')
      go(-1)
      expect(seen.location.pathname).toBe('/elsewhere')
    })

    it('stepped to while it is open already changes nothing, its opener kept', () => {
      const opener = document.body.appendChild(document.createElement('button'))
      setup(['/'])
      opener.focus()
      open(atRoom(KITCHEN))
      const { key } = seen.location
      act(() => seen.control.stepTo(KITCHEN))

      expect(seen.location.key).toBe(key)
      expect(seen.control.openerRef.current).toBe(opener)
    })

    it('is left alone in the address while the Simple view is showing', () => {
      setup(['/spaces/99'], { isHouse: false })

      expect(seen.control.view).toEqual({ kind: 'house' })
      expect(seen.location.pathname).toBe('/spaces/99')
    })
  })
})
