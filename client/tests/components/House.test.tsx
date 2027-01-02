import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useRef, useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import House from '../../src/components/House'
import { AddPlantProvider } from '../../src/context/AddPlantContext'
import { AddSpaceProvider } from '../../src/context/AddSpaceContext'
import SpaceActionsContext from '../../src/context/SpaceActionsContext'
import { useAddSpace } from '../../src/hooks/useAddSpace'
import type { HouseFailure } from '../../src/utils/home/view'
import type { HousePlant, HouseRoom } from '../../src/utils/house/rooms'
import type { HouseStanding } from '../../src/utils/house/standing'
import { HOUSE_VIEW, type HouseView } from '../../src/utils/house/view'
import { housePlant, houseRoom } from '../helpers/house'
import { plantRecord } from '../helpers/records'
import { spaceActionsStub } from '../helpers/spaceActions'

const { createStage, stage } = vi.hoisted(() => {
  const stage = {
    show: vi.fn(),
    stand: vi.fn(),
    placeShut: vi.fn(),
    finishOpening: vi.fn(),
    clearLeft: vi.fn(),
    clearTop: vi.fn(),
    destroy: vi.fn(),
    light: vi.fn(),
    lightPlant: vi.fn(),
    turnBy: vi.fn(),
    tiltBy: vi.fn(),
    resetView: vi.fn(),
    setReducedMotion: vi.fn(),
    placeLabels: vi.fn(),
    placePlot: vi.fn(),
    hoverPlot: vi.fn(),
    focus: vi.fn(),
  }
  return { stage, createStage: vi.fn(() => stage) }
})
vi.mock('../../src/scene/stage', () => ({ createStage }))

const ROOMS: HouseRoom[] = [houseRoom({ id: 1, kind: 'living' })]
const LATE = plantRecord({
  id: 21,
  nickname: 'Monty',
  health_state: 'struggling',
  care_due: ['water'],
  days_until_water: -2,
})
const PLANTED: HouseRoom[] = [
  houseRoom({ id: 1, name: 'Living Room', kind: 'living', plants: [housePlant(11)] }),
  houseRoom({ id: 2, name: 'Kitchen', kind: 'kitchen', plants: [{ ...housePlant(21), plant: LATE }] }),
  houseRoom({ id: 3, name: 'Study', kind: 'office' }),
]

// Stands in for the Add a space dialog, which the layout mounts: it shows the
// dialog's state and closes it as the dialog's Done would.
function AddSpaceStandIn() {
  const { isOpen, close } = useAddSpace()
  return isOpen ? (
    <button type="button" onClick={close}>
      Done adding
    </button>
  ) : null
}

// Lets a test hand the house a new room list, as a refetch would.
let setShownRooms: (rooms: HouseRoom[] | null) => void = () => {}
let setShownStanding: (standing: HouseStanding) => void = () => {}
let setShownBeside: (beside: string) => void = () => {}
let setShownView: (view: HouseView) => void = () => {}
let setDisplayHidden: (isHidden: boolean) => void = () => {}
let setLitPlant: (plantId: number | null) => void = () => {}
const onOpenView = vi.fn()
const onCloseView = vi.fn()
const focusHeading = vi.fn()
const onDrawn = vi.fn()
const onLightPlant = vi.fn()
const onOpened = vi.fn()
const onRoomArrived = vi.fn()
const onHouseWhole = vi.fn()
const roomButtons = { current: new Map<number, HTMLElement>() }
const arrivals = { current: new Set<string>() }

type ShownHouseProps = {
  initialRooms: HouseRoom[] | null
  initialStanding: HouseStanding
  onFailed: (reason: HouseFailure) => void
}

function ShownHouse({ initialRooms, initialStanding, onFailed }: ShownHouseProps) {
  const [rooms, setRooms] = useState(initialRooms)
  const [standing, setStanding] = useState(initialStanding)
  const slotRef = useRef<HTMLDivElement>(null)
  const shutRef = useRef<HTMLDivElement>(null)
  const [beside, setBeside] = useState('nothing')
  const [view, setView] = useState<HouseView>(HOUSE_VIEW)
  const [isDisplayHidden, setIsDisplayHidden] = useState(false)
  const [litPlantId, setLitPlantId] = useState<number | null>(null)
  setLitPlant = setLitPlantId
  setShownBeside = setBeside
  setShownView = setView
  setDisplayHidden = setIsDisplayHidden
  setShownRooms = setRooms
  setShownStanding = setStanding
  return (
    <>
      <div ref={shutRef}>
        <div ref={slotRef} />
        <button type="button">Add your first space</button>
      </div>
      <button type="button">Somewhere else</button>
      <House
        rooms={rooms}
        standing={standing}
        slotRef={slotRef}
        shutRef={shutRef}
        besideShut={beside}
        dotPlantId={null}
        dotPulse={0}
        clearLeft={360}
        clearTop={96}
        isDisplayHidden={isDisplayHidden}
        areTagsShown={view.kind === 'room'}
        litPlantId={litPlantId}
        onLightPlant={onLightPlant}
        onFailed={onFailed}
        view={view}
        onOpenView={onOpenView}
        onCloseView={onCloseView}
        onDrawn={onDrawn}
        onOpened={onOpened}
        onRoomArrived={onRoomArrived}
        onHouseWhole={onHouseWhole}
        onFocusHeading={focusHeading}
        plantButtons={{ current: new Map() }}
        roomButtons={roomButtons}
        arrivals={arrivals}
      />
    </>
  )
}

function rerenderWith(rooms: HouseRoom[] | null) {
  act(() => setShownRooms(rooms))
}

type RenderOptions = { path?: string; standing?: HouseStanding }

function renderHouse(
  onFailed = vi.fn(),
  rooms: HouseRoom[] | null = ROOMS,
  { path = '/', standing = 'open' }: RenderOptions = {},
) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <AddSpaceProvider>
            <AddSpaceStandIn />
            <AddPlantProvider>
              <SpaceActionsContext.Provider value={spaceActionsStub()}>
                <ShownHouse initialRooms={rooms} initialStanding={standing} onFailed={onFailed} />
              </SpaceActionsContext.Provider>
            </AddPlantProvider>
          </AddSpaceProvider>
        ),
        children: ['/', '/spaces/:id'].map((homePath) => ({ path: homePath, element: null })),
      },
      { path: '/spaces/:spaceId/plants/:id', element: <p>Plant page</p> },
    ],
    { initialEntries: [path] },
  )
  return { ...render(<RouterProvider router={router} />), onFailed, router }
}

// The callbacks the house hands its stage; typed here because the test, like the
// app, may not import from scene/ (the scene-wall rule).
type StageOptions = {
  onDrawn: (drawn: 'shut' | 'house') => void
  onOpened: () => void
  onChoosePlot: () => void
  onPoint: (pointed: { roomId: number | null; plantId: number | null }) => void
  onChoosePlant: (plantId: number) => void
  onChooseRoom: (roomId: number) => void
  onRoomArrived: (roomId: number) => void
  onHouseWhole: () => void
  onChooseBack: () => void
  onView: (view: { turned: boolean; atLeft: boolean; atRight: boolean; atAbove: boolean; atLevel: boolean }) => void
}

function stageOptions(): StageOptions {
  return (createStage.mock.calls[0] as unknown as [HTMLCanvasElement, StageOptions])[1]
}

// The stage has loaded and the open house stands on the canvas.
async function drawHouse() {
  await waitFor(() => expect(createStage).toHaveBeenCalled())
  act(() => stageOptions().onDrawn('house'))
}

function giveWebGL2(hasIt: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
    kind === 'webgl2' && hasIt
      ? ({ getExtension: () => null } as unknown as WebGL2RenderingContext)
      : null) as HTMLCanvasElement['getContext'])
}

afterEach(() => {
  vi.restoreAllMocks()
  createStage.mockClear()
  focusHeading.mockClear()
  for (const method of Object.values(stage)) method.mockClear()
  onOpenView.mockClear()
  onCloseView.mockClear()
  onDrawn.mockClear()
  onLightPlant.mockClear()
  onOpened.mockClear()
  onRoomArrived.mockClear()
  onHouseWhole.mockClear()
  arrivals.current.clear()
})

describe('House', () => {
  it('without 3D, reports the failure and never loads the scene', () => {
    giveWebGL2(false)
    const { onFailed } = renderHouse()

    expect(onFailed.mock.calls).toEqual([['no-3d']])
    expect(createStage).not.toHaveBeenCalled()
  })

  it('creates the stage on its canvas, shows the rooms, and destroys it on leaving', async () => {
    giveWebGL2(true)
    const { unmount } = renderHouse()

    await waitFor(() => expect(createStage).toHaveBeenCalledTimes(1))
    expect(stage.clearLeft).toHaveBeenCalledWith(360)
    expect(stage.clearTop).toHaveBeenCalledWith(96)
    expect(stage.show).toHaveBeenCalledWith(ROOMS)
    unmount()
    expect(stage.destroy).toHaveBeenCalledTimes(1)
  })

  it('reports a renderer that will not start as a failure', async () => {
    giveWebGL2(true)
    createStage.mockImplementationOnce(() => {
      throw new Error('no context')
    })
    const { onFailed } = renderHouse()

    await waitFor(() => expect(onFailed.mock.calls).toEqual([['not-loaded']]))
  })

  it('reports a drawing the browser took away', async () => {
    giveWebGL2(true)
    const { onFailed } = renderHouse()
    await drawHouse()
    const [, options] = createStage.mock.lastCall as unknown as [HTMLCanvasElement, { onLost: () => void }]
    act(() => options.onLost())

    expect(onFailed.mock.calls).toEqual([['lost']])
  })

  it('starts its canvas out of sight, so the first drawing fades in whole', () => {
    giveWebGL2(true)
    renderHouse()

    expect(document.querySelector('canvas')).toHaveClass('opacity-0')
  })

  it('lets go of the context it checked 3D with', async () => {
    const loseContext = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
      kind === 'webgl2'
        ? { getExtension: () => ({ loseContext }) }
        : null) as unknown as HTMLCanvasElement['getContext'])
    renderHouse()

    expect(loseContext).toHaveBeenCalled()
    await waitFor(() => expect(createStage).toHaveBeenCalled())
  })

  it('exposes the open house as one image that takes no focus, after a skip link to the list', async () => {
    giveWebGL2(true)
    renderHouse()
    expect(screen.queryByRole('img', { name: 'Your house' })).toBeNull()
    await drawHouse()

    const drawing = screen.getByRole('img', { name: 'Your house' })
    expect(drawing.tabIndex).toBe(-1)
    expect(screen.getByRole('link', { name: 'Skip the drawing: list rooms and plants' })).toHaveAttribute(
      'href',
      '/?view=simple',
    )
  })

  it('names each drawn plant and groups them by room, leaving an empty room out', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    expect(screen.getByRole('group', { name: 'Living Room, 1 plant needs care' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Monty, struggling, 2 days overdue' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Study/ })).not.toBeInTheDocument()
    const [labels] = stage.placeLabels.mock.lastCall as unknown as [
      { rooms: Map<number, HTMLElement>; plants: Map<number, HTMLElement> },
    ]
    expect([...labels.plants.keys()].sort()).toEqual([11, 21])
    expect(labels.plants.get(21)?.querySelector('button')).toHaveAccessibleName(/Monty/)
    expect([...labels.rooms.keys()].sort()).toEqual([1, 2, 3])
  })

  it("names a room's group with the plants due that are not drawn", async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), [houseRoom({ id: 1, name: 'Living Room', plants: [housePlant(11)], moreDue: 3 })])
    await drawHouse()

    expect(screen.getByRole('group', { name: 'Living Room, 4 plants need care, 3 not shown' })).toBeInTheDocument()
  })

  it('opens a room from its name and from a click on its floor', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    fireEvent.click(screen.getByRole('button', { name: /^Open Kitchen/ }))
    act(() => stageOptions().onChooseRoom(3))
    expect(onOpenView.mock.calls).toEqual([[{ kind: 'room', roomId: 2 }], [{ kind: 'room', roomId: 3 }]])
    expect(roomButtons.current.get(2)).toBe(screen.getByRole('button', { name: /^Open Kitchen/ }))
  })

  it('passes on that a room stands alone, and that the house is whole again', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    act(() => stageOptions().onRoomArrived(2))
    act(() => stageOptions().onHouseWhole())
    expect(onRoomArrived).toHaveBeenCalledWith(2)
    expect(onHouseWhole).toHaveBeenCalledOnce()
  })

  it('in an open room names the drawing for it, sends the list there, and a plant goes to its page', async () => {
    giveWebGL2(true)
    const { router } = renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    act(() => setDisplayHidden(true))
    act(() => setShownView({ kind: 'room', roomId: 2 }))

    expect(stage.focus).toHaveBeenLastCalledWith({ kind: 'room', roomId: 2 })
    expect(screen.getByRole('img', { name: 'Kitchen, 1 plant' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Skip the drawing/ })).toHaveAttribute('href', '/spaces/2?view=simple')
    expect(screen.getByRole('button', { name: /^Open Kitchen/ }).closest('[inert]')).not.toBeNull()

    act(() => stageOptions().onChoosePlant(21))
    expect(onOpenView).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/spaces/2/plants/21')
  })

  // A room opened as Home opens one: the house's own labels are away by then.
  async function openKitchen(plants: HousePlant[]) {
    giveWebGL2(true)
    const rooms = [houseRoom({ id: 2, name: 'Kitchen', kind: 'kitchen', plants })]
    const { container } = renderHouse(vi.fn(), rooms)
    await drawHouse()
    act(() => setDisplayHidden(true))
    act(() => setShownView({ kind: 'room', roomId: 2 }))
    const shownTags = () =>
      [...container.querySelectorAll('.plant-tag:not(.opacity-0)')].map((tag) => tag.firstElementChild?.textContent)
    return { container, shownTags }
  }

  it.each([
    ['tags all four plants of a room', [31, 32, 33, 34], ['Plant 31', 'Plant 32', 'Plant 33', 'Plant 34']],
    ['tags none of five until one is lit', [31, 32, 33, 34, 35], []],
  ])('%s, and gives them to the stage', async (_what, ids, tagged) => {
    const { container, shownTags } = await openKitchen(ids.map((id) => housePlant(id)))

    expect(shownTags()).toEqual(tagged)
    expect(container.querySelectorAll('.plant-tag')).toHaveLength(ids.length)
    const placed = stage.placeLabels.mock.lastCall as unknown as [{ tags: Map<number, HTMLElement> }]
    expect([...placed[0].tags.keys()]).toEqual(ids)
  })

  it('lights the plant it is told of, whose tag shows even in a crowded room', async () => {
    const { shownTags } = await openKitchen([31, 32, 33, 34, 35].map((id) => housePlant(id)))

    act(() => setLitPlant(33))
    expect(shownTags()).toEqual(['Plant 33'])
    expect(stage.lightPlant).toHaveBeenLastCalledWith(33)
    act(() => setLitPlant(null))
    expect(shownTags()).toEqual([])
    expect(stage.lightPlant).toHaveBeenLastCalledWith(null)
  })

  it("fades a plant's tag out when it leaves the room", async () => {
    const { container } = await openKitchen([31, 32].map((id) => housePlant(id)))
    const names = () => [...container.querySelectorAll('.plant-tag')].map((tag) => tag.firstElementChild?.textContent)

    act(() => setShownRooms([houseRoom({ id: 2, name: 'Kitchen', kind: 'kitchen', plants: [housePlant(31)] })]))
    expect(names()).toEqual(['Plant 31', 'Plant 32'])
    await waitFor(() => expect(names()).toEqual(['Plant 31']))
  })

  it('says which plant of an opened room is pointed at, and lets go only of its own', async () => {
    await openKitchen([31, 32].map((id) => housePlant(id)))

    act(() => stageOptions().onPoint({ roomId: null, plantId: 31 }))
    act(() => stageOptions().onPoint({ roomId: null, plantId: 32 }))
    act(() => stageOptions().onPoint({ roomId: null, plantId: null }))
    act(() => stageOptions().onPoint({ roomId: null, plantId: null }))
    expect(onLightPlant.mock.calls).toEqual([
      [31, true],
      [31, false],
      [32, true],
      [32, false],
    ])
  })

  it('tells the stage of an opened room before handing it the plants that room gains', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    stage.focus.mockClear()
    stage.show.mockClear()

    act(() => {
      setShownView({ kind: 'room', roomId: 1 })
      setShownRooms([{ ...PLANTED[0], plants: [housePlant(11), housePlant(12)] }, ...PLANTED.slice(1)])
    })
    expect(stage.show).toHaveBeenCalledOnce()
    expect(stage.focus.mock.invocationCallOrder[0]).toBeLessThan(stage.show.mock.invocationCallOrder[0])
  })

  it('chooses nothing by a press that only closes an open menu', async () => {
    giveWebGL2(true)
    const { container } = renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    const canvas = container.querySelector('canvas') as HTMLCanvasElement
    fireEvent.click(screen.getByRole('button', { name: 'Kitchen actions' }))

    fireEvent.pointerDown(canvas)
    fireEvent.mouseDown(canvas)
    act(() => stageOptions().onChooseRoom(1))
    act(() => stageOptions().onChoosePlant(11))
    act(() => stageOptions().onChoosePlot())
    act(() => stageOptions().onChooseBack())
    expect(onOpenView).not.toHaveBeenCalled()
    expect(onCloseView).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Done adding' })).toBeNull()

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    fireEvent.pointerDown(canvas)
    act(() => stageOptions().onChooseRoom(1))
    expect(onOpenView).toHaveBeenCalledOnce()
  })

  it.each([
    ['its own address, so a list standing in later does not go there', '/spaces/2', 1],
    ['but not one that asks for the list, which is the list’s to arrive at', '/spaces/2?view=simple', 0],
  ])('marks as gone to %s', async (_which, path, marked) => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED, { path })
    expect(arrivals.current.size).toBe(0)
    await drawHouse()

    expect(arrivals.current.size).toBe(marked)
  })

  it('keeps a room lit while its menu is open, whatever the pointer does', async () => {
    giveWebGL2(true)
    const { container } = renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    fireEvent.click(screen.getByRole('button', { name: 'Kitchen actions' }))
    expect(stage.light).toHaveBeenLastCalledWith(2)

    fireEvent.pointerLeave(container.querySelector('.absolute.inset-0') as Element)
    act(() => stageOptions().onPoint({ roomId: 1, plantId: null }))
    expect(stage.light).toHaveBeenLastCalledWith(2)

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    act(() => stageOptions().onPoint({ roomId: 1, plantId: null }))
    expect(stage.light).toHaveBeenLastCalledWith(1)
  })

  it('lets a room light again after the room whose menu was open has gone', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    fireEvent.click(screen.getByRole('button', { name: 'Kitchen actions' }))
    expect(stage.light).toHaveBeenLastCalledWith(2)

    rerenderWith(PLANTED.filter((room) => room.id !== 2))
    act(() => stageOptions().onPoint({ roomId: 1, plantId: null }))
    expect(stage.light).toHaveBeenLastCalledWith(1)
  })

  it('asks Home to focus the page heading when the room holding focus goes, and not for another room', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    screen.getByRole('button', { name: 'Kitchen actions' }).focus()

    rerenderWith(PLANTED.filter((room) => room.id !== 1))
    expect(focusHeading).not.toHaveBeenCalled()

    rerenderWith(PLANTED.filter((room) => room.id !== 1 && room.id !== 2))
    expect(focusHeading).toHaveBeenCalledTimes(1)
  })

  it('gives a room added from the plot focus once the dialog has closed, and not before', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    act(() => stageOptions().onChoosePlot())
    const done = screen.getByRole('button', { name: 'Done adding' })
    done.focus()
    rerenderWith([...PLANTED, houseRoom({ id: 4, name: 'Hall' })])
    expect(screen.getByRole('button', { name: 'Add a plant to Hall' })).not.toHaveFocus()

    fireEvent.click(done)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add a plant to Hall' })).toHaveFocus())
  })

  it('forgets a plot opening that was cancelled, so a later room takes no focus from elsewhere', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    act(() => stageOptions().onChoosePlot())
    fireEvent.click(screen.getByRole('button', { name: 'Done adding' }))
    const kitchenAdd = screen.getByRole('button', { name: 'Add a plant to Kitchen' })
    kitchenAdd.focus()
    rerenderWith([...PLANTED, houseRoom({ id: 4, name: 'Hall' })])
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(kitchenAdd).toHaveFocus()
  })

  it('lights the room the pointer is over, and lets the keyboard take the light from a resting pointer', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    act(() => stageOptions().onPoint({ roomId: 1, plantId: null }))
    expect(stage.light).toHaveBeenLastCalledWith(1)

    fireEvent.focus(screen.getByRole('button', { name: /Monty/ }))
    expect(stage.light).toHaveBeenLastCalledWith(2)

    act(() => stageOptions().onPoint({ roomId: 1, plantId: null }))
    expect(stage.light).toHaveBeenLastCalledWith(1)
  })

  it('brings a plant forward from its button and from a click in the drawing, never leaving the house', async () => {
    giveWebGL2(true)
    const { router } = renderHouse(vi.fn(), PLANTED)
    await drawHouse()

    fireEvent.click(screen.getByRole('button', { name: /Monty/ }))
    act(() => stageOptions().onChoosePlant(11))

    expect(onOpenView.mock.calls).toEqual([[{ kind: 'plant', plantId: 21 }], [{ kind: 'plant', plantId: 11 }]])
    expect(router.state.location.pathname).toBe('/')
  })

  it('chooses nothing in the drawing while the display elements leave', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    act(() => setDisplayHidden(true))

    act(() => stageOptions().onChoosePlant(11))
    act(() => stageOptions().onChooseRoom(1))
    act(() => stageOptions().onChoosePlot())
    expect(onOpenView).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Done adding' })).toBeNull()
  })

  it('clips its labels a little above the house space, below the title', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    const layer = screen.getByRole('button', { name: /Monty/ }).closest('[style*="clip-path"]')
    expect(layer?.getAttribute('style')).toContain('inset(48px 0')
  })

  it('hides its labels and move buttons with the display elements, before the stage moves', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    stage.focus.mockClear()
    act(() => setDisplayHidden(true))

    expect(screen.getByRole('button', { name: /Monty/ }).closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('group', { name: 'Move the house' })).toHaveAttribute('inert')
    expect(stage.focus).not.toHaveBeenCalledWith({ kind: 'plant', plantId: 21 })

    act(() => setDisplayHidden(false))
    expect(screen.getByRole('group', { name: 'Move the house' })).not.toHaveAttribute('inert')
  })

  it('tells the stage a plant is forward, steps its labels and move buttons aside, and goes back on a click in the drawing', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    act(() => setShownView({ kind: 'plant', plantId: 21 }))

    expect(stage.focus).toHaveBeenLastCalledWith({ kind: 'plant', plantId: 21 })
    expect(screen.getByRole('button', { name: /Monty/ }).closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('group', { name: 'Move the house' })).toHaveAttribute('inert')
    act(() => stageOptions().onChooseBack())
    expect(onCloseView).toHaveBeenCalledOnce()

    act(() => setShownView(HOUSE_VIEW))
    expect(stage.focus).toHaveBeenLastCalledWith({ kind: 'house' })
    expect(screen.getByRole('group', { name: 'Move the house' })).not.toHaveAttribute('inert')
  })

  it('turns, tilts and resets through the move buttons, marking a limit as unavailable', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    const group = screen.getByRole('group', { name: 'Move the house' })
    expect(screen.queryByRole('button', { name: 'Reset view' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Turn right' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tilt to look from above' }))
    expect(stage.turnBy).toHaveBeenCalledWith(1)
    expect(stage.tiltBy).toHaveBeenCalledWith(-1)

    act(() => stageOptions().onView({ turned: true, atLeft: true, atRight: false, atAbove: false, atLevel: false }))
    const turnLeft = screen.getByRole('button', { name: 'Turn left' })
    expect(turnLeft).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(turnLeft)
    expect(stage.turnBy).not.toHaveBeenCalledWith(-1)

    const reset = await screen.findByRole('button', { name: 'Reset view' })
    reset.focus()
    fireEvent.click(reset)
    expect(stage.resetView).toHaveBeenCalled()
    expect(group).toContainElement(document.activeElement as HTMLElement)
    expect(document.activeElement).toBe(turnLeft)
  })

  it('rings and coral or paper callouts match the plants that need care, the number the headline counts', async () => {
    giveWebGL2(true)
    const due = plantRecord({ id: 31, care_due: ['feed'], days_until_feed: 0 })
    const rain = plantRecord({ id: 32, left_to_rain: true })
    const rooms = [
      ...PLANTED,
      houseRoom({
        id: 4,
        plants: [
          { ...housePlant(31), plant: due },
          { ...housePlant(32), plant: rain },
        ],
      }),
    ]
    const { container } = renderHouse(vi.fn(), rooms)
    await drawHouse()
    const needCare = rooms.flatMap((room) => room.plants).filter(({ plant }) => plant.care_due.length > 0)

    expect(container.querySelectorAll('.care-ring')).toHaveLength(needCare.length)
    const careCallouts = container.querySelectorAll('[role=group][aria-label$="care"] button')
    expect(careCallouts).toHaveLength(needCare.length)
  })

  it('lights a plant room on hovering its callout without placing the labels again', async () => {
    giveWebGL2(true)
    renderHouse(vi.fn(), PLANTED)
    await drawHouse()
    stage.placeLabels.mockClear()

    fireEvent.pointerEnter(screen.getByRole('button', { name: /Monty/ }))
    expect(stage.light).toHaveBeenLastCalledWith(2)
    expect(stage.placeLabels).not.toHaveBeenCalled()

    fireEvent.focus(screen.getByRole('button', { name: /Monty/ }))
    expect(stage.placeLabels).toHaveBeenCalled()
  })

  describe('while it is shut or opening', () => {
    it("measures the page's place for the shut house before it says how the house stands", async () => {
      giveWebGL2(true)
      renderHouse(vi.fn(), null, { standing: 'shut-lit' })
      await waitFor(() => expect(stage.show).toHaveBeenCalledWith([]))

      expect(stage.placeShut).toHaveBeenCalledWith({ left: 0, top: 0, width: 0, height: 0 })
      expect(stage.stand).toHaveBeenLastCalledWith('shut-lit')
      expect(stage.placeShut.mock.invocationCallOrder[0]).toBeLessThan(stage.stand.mock.invocationCallOrder[0])
      expect(stage.stand.mock.invocationCallOrder[0]).toBeLessThan(stage.show.mock.invocationCallOrder[0])
    })

    it('measures that place again when what stands beside it changes, which moves it', async () => {
      giveWebGL2(true)
      renderHouse(vi.fn(), [], { standing: 'shut-lit' })
      await waitFor(() => expect(stage.placeShut).toHaveBeenCalled())
      stage.placeShut.mockClear()

      act(() => setShownBeside('invitation'))
      expect(stage.placeShut).toHaveBeenCalledOnce()
    })

    it('offers the way past an open house whose drawing is still on its way', async () => {
      giveWebGL2(true)
      renderHouse(vi.fn(), PLANTED)

      expect(screen.getByRole('link', { name: /^Skip the drawing/ })).not.toHaveAttribute('inert')
      await waitFor(() => expect(createStage).toHaveBeenCalled())
    })

    it('offers nothing of the house until it is open and drawn', async () => {
      giveWebGL2(true)
      const { container } = renderHouse(vi.fn(), PLANTED, { standing: 'opening' })
      await drawHouse()
      expect(container.querySelector('canvas')).toHaveAttribute('data-drawn', 'house')
      expect(screen.queryByRole('img', { name: 'Your house' })).toBeNull()
      expect(screen.getByRole('link', { name: /^Skip the drawing/ })).toHaveAttribute('inert')
      expect(screen.getByRole('button', { name: /Monty/ }).closest('[inert]')).not.toBeNull()

      act(() => stageOptions().onOpened())
      expect(onOpened).toHaveBeenCalledOnce()
      act(() => setShownStanding('open'))
      expect(screen.getByRole('img', { name: 'Your house' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Monty/ }).closest('[inert]')).toBeNull()
    })

    it('finishes the opening on any key or press, but not on the one that started it', async () => {
      giveWebGL2(true)
      renderHouse(vi.fn(), PLANTED, { standing: 'shut-lit' })
      await waitFor(() => expect(createStage).toHaveBeenCalled())
      // Stamped by hand: jsdom's events don't run on the clock of performance.now().
      const startedIt = new KeyboardEvent('keydown', { key: 'Escape' })
      Object.defineProperty(startedIt, 'timeStamp', { value: performance.now() })
      act(() => setShownStanding('opening'))
      window.dispatchEvent(startedIt)
      expect(stage.finishOpening).not.toHaveBeenCalled()

      await new Promise((resolve) => setTimeout(resolve, 5))
      fireEvent.keyDown(document.body, { key: 'a' })
      expect(stage.finishOpening).toHaveBeenCalledTimes(1)
      fireEvent.pointerDown(document.body)
      expect(stage.finishOpening).toHaveBeenCalledTimes(2)

      act(() => setShownStanding('open'))
      fireEvent.keyDown(document.body, { key: 'a' })
      expect(stage.finishOpening).toHaveBeenCalledTimes(2)
    })

    it.each([
      ['with nothing focused', () => {}, true],
      ['from the words still fading out', () => screen.getByRole('button', { name: /first space/ }).focus(), true],
      ['not from elsewhere', () => screen.getByRole('button', { name: 'Somewhere else' }).focus(), false],
    ])('puts focus on the first room once the house has opened, %s', async (_name, moveFocus, isMoved) => {
      giveWebGL2(true)
      renderHouse(vi.fn(), [], { standing: 'shut-lit' })
      await waitFor(() => expect(createStage).toHaveBeenCalled())
      moveFocus()
      rerenderWith(ROOMS)
      act(() => setShownStanding('opening'))
      act(() => stageOptions().onDrawn('house'))
      const addPlant = screen.getByRole('button', { name: 'Add a plant to Room' })
      expect(addPlant).not.toHaveFocus()

      act(() => setShownStanding('open'))
      expect(document.activeElement === addPlant).toBe(isMoved)
    })
  })
})
