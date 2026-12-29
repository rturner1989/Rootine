import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import { type Location, MemoryRouter, type NavigateFunction, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { type HouseViewControl, useHouseView } from '../../src/hooks/useHouseView'
import { plantRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const plants = [plantRecord({ id: 1 }), plantRecord({ id: 2, nickname: 'Fern' })]

type Seen = { control: HouseViewControl; location: Location; navigate: NavigateFunction }
let seen: Seen
// What Home hands the hook: the plant buttons on the house, and the heading.
const plantButtons = { current: new Map<number, HTMLElement>() }
const detailsColumns = { current: new Set<HTMLElement>() }
const focusHeading = vi.fn()
const houseSettled = { value: true }

function Probe({ isReady }: { isReady: boolean }) {
  const control = useHouseView({
    isReady,
    isPresent: true,
    plants,
    plantButtons,
    detailsColumns,
    focusHeading,
    isHouseSettled: houseSettled.value,
  })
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
    plantButtons.current.clear()
    detailsColumns.current.clear()
    focusHeading.mockClear()
    houseSettled.value = true
    document.body.innerHTML = ''
  })

  it("returns focus to the plant's button on the house when a view from the address closes", () => {
    const fernButton = document.body.appendChild(document.createElement('button'))
    plantButtons.current.set(2, fernButton)
    setup(['/?plant_id=2'])

    act(() => seen.control.closeView())

    expect(fernButton).toHaveFocus()
    expect(focusHeading).not.toHaveBeenCalled()
  })

  it('waits for the house to settle before returning focus to the plant button', () => {
    const fernButton = document.body.appendChild(document.createElement('button'))
    plantButtons.current.set(2, fernButton)
    const { setReady } = setup(['/?plant_id=2'])

    houseSettled.value = false
    setReady(true)
    act(() => seen.control.closeView())
    expect(fernButton).not.toHaveFocus()

    houseSettled.value = true
    setReady(true)
    expect(fernButton).toHaveFocus()
  })

  it('returns focus to the plant button, not the page, when the plant was opened by a click in the drawing', () => {
    const fernButton = document.body.appendChild(document.createElement('button'))
    plantButtons.current.set(2, fernButton)
    setup(['/'])
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))

    act(() => seen.control.closeView())

    expect(fernButton).toHaveFocus()
  })

  it('treats focus left on the main area as no opener either', () => {
    const fernButton = document.body.appendChild(document.createElement('button'))
    plantButtons.current.set(2, fernButton)
    const main = document.body.appendChild(document.createElement('main'))
    main.tabIndex = -1
    setup(['/'])
    main.focus()
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))

    act(() => seen.control.closeView())

    expect(fernButton).toHaveFocus()
  })

  it('asks for the heading when the plant has no button on the house', () => {
    setup(['/?plant_id=2'])

    act(() => seen.control.closeView())

    expect(focusHeading).toHaveBeenCalledTimes(1)
  })

  it('counts focus left in a column still fading out as free, though another column has arrived', () => {
    const fernButton = document.body.appendChild(document.createElement('button'))
    plantButtons.current.set(2, fernButton)
    const leaving = document.body.appendChild(document.createElement('div'))
    const leavingBack = leaving.appendChild(document.createElement('button'))
    const arrived = document.body.appendChild(document.createElement('div'))
    detailsColumns.current.add(leaving).add(arrived)
    setup(['/?plant_id=2'])
    leavingBack.focus()

    act(() => seen.control.closeView())

    expect(fernButton).toHaveFocus()
  })

  it('leaves focus alone when the person has moved it somewhere else', () => {
    const fernButton = document.body.appendChild(document.createElement('button'))
    plantButtons.current.set(2, fernButton)
    const elsewhere = document.body.appendChild(document.createElement('input'))
    setup(['/?plant_id=2'])
    elsewhere.focus()

    act(() => seen.control.closeView())

    expect(elsewhere).toHaveFocus()
    expect(focusHeading).not.toHaveBeenCalled()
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

  it('fetches the page of a plant it opens ahead', () => {
    setup(['/'])

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    expect(request).toHaveBeenCalledWith('/api/v1/plants/2', expect.anything())
  })

  it('goes back only over entries it pushed, so a reloaded view closes in place', () => {
    setup(['/elsewhere', '/?view=house&plant_id=2'])
    expect(seen.control.view).toEqual({ kind: 'plant', plantId: 2 })

    act(() => seen.control.closeView())
    expect(seen.location.pathname).toBe('/')
    expect(seen.location.search).toBe('?view=house')
    expect(seen.control.view).toEqual({ kind: 'house' })
  })

  it('does nothing on a second close of the same view, rather than going back twice', () => {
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

  it('opens once when pressed again before the house has drawn', () => {
    const { setReady } = setup(['/elsewhere', '/?view=house'], false)

    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    act(() => seen.control.openView({ kind: 'plant', plantId: 2 }))
    setReady(true)
    act(() => seen.control.closeView())

    expect(seen.location.search).toBe('?view=house')
    act(() => seen.navigate(-1))
    expect(seen.location.pathname).toBe('/elsewhere')
  })
})
