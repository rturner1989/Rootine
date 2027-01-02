import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { Fragment, type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAddSpace } from '../hooks/useAddSpace'
import { useRoomChanges } from '../hooks/useRoomChanges'
import type { Labels, PointedAt, Stage, ViewState } from '../scene/stage'
import { roomPlantAddress } from '../utils/address'
import { isFocusLostOrIn, isFocusWaitingIn, isOverlayOpen } from '../utils/focus'
import { type HouseFailure, listForNow } from '../utils/home/view'
import { canDrawHouse } from '../utils/house/canDraw'
import { type HouseRoom, MOST_TAGS } from '../utils/house/rooms'
import type { HouseStanding } from '../utils/house/standing'
import { FROM_HOUSE, type HouseView, LABEL_HEADROOM_PX } from '../utils/house/view'
import { keepElement } from '../utils/keepElement'
import { TRANSITION } from '../utils/motion'
import { pluralize } from '../utils/pluralize'
import PlantLabel from './house/PlantLabel'
import PlantTag from './house/PlantTag'
import Plot from './house/Plot'
import RoomLabel from './house/RoomLabel'
import TurnButtons from './house/TurnButtons'

// clearLeft / clearTop: pixels on the left and top that the cards and the title
// cover; at rest the house fits below and right of them. isDisplayHidden: the
// labels and move buttons leave with the title and cards, before the stage moves.
// areTagsShown: an opened room's details are there, so its plants may have their
// tags. litPlantId: the plant pointed at in that room, on its tile or here.
// dotPlantId: the drawn plant whose pot wears the gold dot, if any; dotPulse
// goes up each time a medal is chosen, which pulses the dot. onFocusHeading
// puts focus on the page heading, when a room that held it goes; plantButtons
// and roomButtons are Home's maps of the buttons drawn for plants and for rooms'
// names, to return focus to one.
// arrivals: the navigations whose room has been gone to, in either view.
// rooms is null until Home's lists are in. standing says what is drawn, and
// slotRef is the page's place for the shut house, shutRef that place and the words
// beside it, which may still be fading out as the house opens. besideShut says which
// words those are: when it changes the place may have moved, so it is measured
// again. onDrawn: what the drawing shows from now on; onOpened: an opening has
// finished; onRoomArrived and onHouseWhole as the stage has them.
export type HouseProps = {
  rooms: HouseRoom[] | null
  standing: HouseStanding
  slotRef: RefObject<HTMLDivElement | null>
  shutRef: RefObject<HTMLDivElement | null>
  besideShut: string
  dotPlantId: number | null
  dotPulse: number
  clearLeft: number
  clearTop: number
  isDisplayHidden: boolean
  areTagsShown: boolean
  litPlantId: number | null
  onLightPlant: (plantId: number, isLit: boolean) => void
  onFailed: (reason: HouseFailure) => void
  arrivals: RefObject<Set<string>>
  view: HouseView
  onOpenView: (view: HouseView) => void
  onCloseView: () => void
  onDrawn: (drawn: 'shut' | 'house') => void
  onOpened: () => void
  onRoomArrived: (roomId: number) => void
  onHouseWhole: () => void
  onFocusHeading: () => void
  plantButtons: RefObject<Map<number, HTMLElement>>
  roomButtons: RefObject<Map<number, HTMLElement>>
}

// Every plant in the room that needs care, then how many of those aren't drawn.
function needCareLabel(room: HouseRoom): string {
  const total = room.needCare
  const needCare = `${pluralize(total, 'plant')} ${total === 1 ? 'needs' : 'need'} care`
  if (room.moreDue === 0) return needCare

  return `${needCare}, ${room.moreDue} not shown`
}

const NO_ROOMS: HouseRoom[] = []

// The React Compiler can't compile import() inside a component, so it lives here.
const loadStage = () => import('../scene/stage')

// Finds out whether the house could be drawn now, before Home swaps to it: why
// not, or null. The house's own import() then has the code at once.
export function loadHouse(): Promise<HouseFailure | null> {
  if (!canDrawHouse()) return Promise.resolve('no-3d')

  return loadStage().then(
    () => null,
    () => 'not-loaded',
  )
}

// The one door from React into scene/. The canvas and its stage are made once for
// a visit and survive refetches and changes of query string; the stage is told
// new rooms and decides what to redraw. It is loaded with import(), not
// React.lazy, which remembers a failed import for good (house doc §9.6).
export default function House({
  rooms: knownRooms,
  standing,
  slotRef,
  shutRef,
  besideShut,
  dotPlantId,
  dotPulse,
  clearLeft,
  clearTop,
  isDisplayHidden,
  areTagsShown,
  litPlantId,
  onLightPlant,
  onFailed,
  view: shownView,
  onOpenView,
  onCloseView,
  onDrawn,
  onOpened,
  onRoomArrived,
  onHouseWhole,
  onFocusHeading,
  plantButtons,
  roomButtons,
  arrivals,
}: HouseProps) {
  const rooms = knownRooms ?? NO_ROOMS
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const labelElements = useRef<Labels>({ rooms: new Map(), plants: new Map(), tags: new Map() })
  const litRoomRef = useRef<number | null>(null)
  const pointedPlantRef = useRef<number | null>(null)
  const addPlantButtons = useRef(new Map<number, HTMLElement>())
  const plotButtonRef = useRef<HTMLButtonElement>(null)
  const plotElementRef = useRef<HTMLElement | null>(null)
  // A room added through the plot arrives while the Add a space dialog still
  // shows "added"; it waits here and takes focus once the dialog has closed.
  const roomFromPlotRef = useRef<number | null>(null)
  const isAddingFromPlotRef = useRef(false)
  // The room whose menu is open stays lit: its panel is drawn outside the
  // labels, so leaving the house or the label for it must not take the light.
  const [menuRoomId, setMenuRoomId] = useState<number | null>(null)
  const menuRoomRef = useRef<number | null>(null)
  // A room that arrives while the house is still shut waits here for its label.
  const roomToFocusRef = useRef<number | null>(null)
  const [drawn, setDrawn] = useState<'nothing' | 'shut' | 'house'>('nothing')
  // Labels, plot and buttons belong to the open house, once it stands there.
  const isOpen = standing === 'open' && drawn === 'house'
  const areControlsHidden = !isOpen || shownView.kind !== 'house' || isDisplayHidden
  const openedRoom = shownView.kind === 'room' ? rooms.find((room) => room.id === shownView.roomId) : undefined
  const [view, setView] = useState<ViewState>({
    turned: false,
    atLeft: false,
    atRight: false,
    atAbove: false,
    atLevel: false,
  })
  const isReducedMotion = useReducedMotionConfig() ?? false
  const location = useLocation()
  const navigate = useNavigate()
  // A press that closes an open menu does only that: what it lands on in the
  // drawing is not chosen.
  const isClosingPressRef = useRef(false)
  const { open: openAddSpace, isOpen: isAddSpaceOpen } = useAddSpace()
  const roomOfPlant = new Map(rooms.flatMap((room) => room.plants.map((plant) => [plant.id, room.id] as const)))

  // Pointer moves and focus moves both land here, so whichever moved last
  // decides the lit room: a pointer resting on one room never takes the light
  // back from the room the keyboard has tabbed into.
  function lightRoom(roomId: number | null) {
    if (menuRoomRef.current !== null) return
    if (roomId === litRoomRef.current) return

    litRoomRef.current = roomId
    stageRef.current?.light(roomId)
  }

  // Every way of choosing a plant (its button, Enter, Space, a click in the
  // drawing) lands here.
  function openPlant(plantId: number) {
    onOpenView({ kind: 'plant', plantId })
  }

  function openRoom(roomId: number) {
    onOpenView({ kind: 'room', roomId })
  }

  function goToRoom(roomId: number) {
    const button = addPlantButtons.current.get(roomId)
    if (!button) return

    button.focus({ preventScroll: true })
    lightRoom(roomId)
  }

  // Focus moving between labels changes where a focused one is kept, even
  // within one room, so the stage places them again.
  function refreshLabels() {
    stageRef.current?.placeLabels(labelElements.current)
  }

  function addSpaceFromPlot() {
    isAddingFromPlotRef.current = true
    roomFromPlotRef.current = null
    openAddSpace()
  }

  // A frame after closing, once the dialog has handed focus back (to the plot,
  // or to <main> when the plot was clicked in the drawing). Focus that has gone
  // somewhere else, such as the Add a plant dialog it offers next, stays.
  const finishAddingFromPlot = useEffectEvent(() => {
    if (!isAddingFromPlotRef.current) return

    isAddingFromPlotRef.current = false
    const roomId = roomFromPlotRef.current
    roomFromPlotRef.current = null
    if (roomId === null) return

    requestAnimationFrame(() => {
      if (isFocusWaitingIn(plotButtonRef.current)) goToRoom(roomId)
    })
  })

  useEffect(() => {
    if (!isAddSpaceOpen) finishAddingFromPlot()
  }, [isAddSpaceOpen])

  // Where the page keeps a place for the shut house, as the canvas sees it. The
  // stage remembers it once the page has let the place go, to open from there.
  function placeShut(stage: Stage) {
    const slot = slotRef.current?.getBoundingClientRect()
    const canvas = canvasRef.current?.getBoundingClientRect()
    if (!slot || !canvas) return

    stage.placeShut({
      left: slot.left - canvas.left,
      top: slot.top - canvas.top,
      width: slot.width,
      height: slot.height,
    })
  }

  const fail = useEffectEvent((reason: HouseFailure) => onFailed(reason))
  const showLatest = useEffectEvent((stage: Stage) => {
    stage.setReducedMotion(isReducedMotion)
    stage.clearLeft(clearLeft)
    stage.clearTop(clearTop)
    placeShut(stage)
    stage.stand(standing)
    stage.show(rooms)
    stage.placeLabels(labelElements.current)
    stage.placePlot(plotElementRef.current)
    stage.light(litRoomRef.current)
    stage.focus(shownView)
    stage.lightPlant(litPlantId)
  })
  const goBack = useEffectEvent(() => {
    if (!isClosingPressRef.current) onCloseView()
  })
  const reportDrawn = useEffectEvent((next: 'shut' | 'house') => {
    setDrawn(next)
    onDrawn(next)
  })
  const reportOpened = useEffectEvent(() => onOpened())
  const reportRoomArrived = useEffectEvent((roomId: number) => onRoomArrived(roomId))
  const reportHouseWhole = useEffectEvent(() => onHouseWhole())
  // Nothing in the drawing is chosen while the display elements leave: the
  // stage is still on the house, but a plant is already on its way forward.
  // In an opened room a plant goes to its page, as its tile does.
  const choosePlant = useEffectEvent((plantId: number) => {
    if (isClosingPressRef.current) return

    if (openedRoom) navigate(roomPlantAddress(openedRoom.id, plantId))
    else if (!isDisplayHidden) openPlant(plantId)
  })
  const chooseRoom = useEffectEvent((roomId: number) => {
    if (!isDisplayHidden && !isClosingPressRef.current) openRoom(roomId)
  })
  const chooseAddSpace = useEffectEvent(() => {
    if (!isDisplayHidden && !isClosingPressRef.current) addSpaceFromPlot()
  })
  const pointAt = useEffectEvent((pointed: PointedAt) => {
    lightRoom(pointed.roomId)
    const before = pointedPlantRef.current
    pointedPlantRef.current = openedRoom ? pointed.plantId : null
    if (before !== null) onLightPlant(before, false)
    if (pointedPlantRef.current !== null) onLightPlant(pointedPlantRef.current, true)
  })

  function keepRoomLabel(roomId: number, element: HTMLElement | null) {
    keepElement(labelElements.current.rooms, roomId, element)
  }

  function keepPlantLabel(plantId: number, element: HTMLElement | null) {
    keepElement(labelElements.current.plants, plantId, element)
  }

  function keepPlantTag(plantId: number, element: HTMLElement | null) {
    keepElement(labelElements.current.tags, plantId, element)
  }

  function keepPlantButton(plantId: number, element: HTMLElement | null) {
    keepElement(plantButtons.current, plantId, element)
  }

  function keepRoomButton(roomId: number, element: HTMLElement | null) {
    keepElement(roomButtons.current, roomId, element)
  }

  function keepAddPlantButton(roomId: number, element: HTMLElement | null) {
    keepElement(addPlantButtons.current, roomId, element)
  }

  function focusRoom(roomId: number) {
    lightRoom(roomId)
    refreshLabels()
  }

  function holdForMenu(roomId: number, isOpen: boolean) {
    if (isOpen) {
      lightRoom(roomId)
      menuRoomRef.current = roomId
      setMenuRoomId(roomId)
      return
    }
    if (menuRoomRef.current !== roomId) return

    menuRoomRef.current = null
    setMenuRoomId(null)
    const stillHere = labelsRef.current?.contains(document.activeElement)
    if (!stillHere) lightRoom(null)
  }

  // Focusing or pointing at a plant's button lights its room, as pointing at
  // the plant in the drawing does.
  function lightRoomOf(plantId: number) {
    lightRoom(roomOfPlant.get(plantId) ?? null)
  }

  function focusPlant(plantId: number) {
    lightRoomOf(plantId)
    refreshLabels()
  }

  function leaveLabels(event: React.FocusEvent) {
    refreshLabels()
    if (labelsRef.current?.contains(event.relatedTarget as Node | null)) return

    lightRoom(null)
  }

  // An address seen here needs no arriving at later: a Simple view standing in
  // for a drawing lost in a room must not scroll there, or take focus. The
  // address that asks for that view is the Simple view's to arrive at, though the
  // house is still here as they change places.
  const asksForList = new URLSearchParams(location.search).has('view')
  useEffect(() => {
    if (isOpen && !asksForList) arrivals.current.add(location.key)
  }, [location.key, isOpen, asksForList, arrivals])

  // A room that went (archived, deleted) took the focused control with it:
  // focus goes to the page's heading. A room that arrived takes focus when
  // nothing else has it; one added from the plot takes it once its dialog
  // has handed focus back to the plot.
  useRoomChanges(knownRooms?.map((room) => room.id) ?? null, ({ added, removed }) => {
    // An unmounting menu never says it closed, so a room that went with its
    // menu open would otherwise hold the light for good.
    if (menuRoomRef.current !== null && removed.includes(menuRoomRef.current)) {
      menuRoomRef.current = null
      setMenuRoomId(null)
    }
    if (removed.length > 0 && isFocusLostOrIn()) onFocusHeading()
    const [newest] = added.slice(-1)
    // With a plant forward or a room open the labels are away.
    if (newest === undefined || (isOpen && areControlsHidden)) return

    if (!isOpen) {
      roomToFocusRef.current = newest
      return
    }
    if (isAddingFromPlotRef.current && isAddSpaceOpen) {
      roomFromPlotRef.current = newest
      return
    }
    if (isFocusLostOrIn(plotButtonRef.current)) goToRoom(newest)
  })

  // The room the house opened for takes focus, as one added from the plot does,
  // unless the person has moved on meanwhile. Focus still on the button that led
  // here, on its way out with the shut house, has not.
  const focusFirstRoom = useEffectEvent(() => {
    const roomId = roomToFocusRef.current
    if (!isOpen || roomId === null) return

    roomToFocusRef.current = null
    if (isFocusWaitingIn(shutRef.current)) goToRoom(roomId)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: opening isn't read here, its change is the trigger
  useEffect(() => focusFirstRoom(), [isOpen])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (!canDrawHouse()) {
      fail('no-3d')
      return
    }

    let isCancelled = false
    // The catch takes a failed import and a renderer that will not start alike.
    loadStage()
      .then(({ createStage }) => {
        if (isCancelled) return

        const stage = createStage(canvas, {
          onDrawn: reportDrawn,
          onOpened: reportOpened,
          onLost: () => fail('lost'),
          onPoint: pointAt,
          onChoosePlant: choosePlant,
          onChoosePlot: chooseAddSpace,
          onChooseRoom: chooseRoom,
          onChooseBack: goBack,
          onRoomArrived: reportRoomArrived,
          onHouseWhole: reportHouseWhole,
          onView: setView,
        })
        stageRef.current = stage
        showLatest(stage)
      })
      .catch(() => {
        if (!isCancelled) fail('not-loaded')
      })
    return () => {
      isCancelled = true
      litRoomRef.current = null
      stageRef.current?.destroy()
      stageRef.current = null
    }
  }, [])

  const placeShutNow = useEffectEvent(() => {
    if (stageRef.current) placeShut(stageRef.current)
  })

  // Measured before the stage is told how the house stands. The slot only moves
  // when the canvas is resized or the page changes round it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the standing, what is beside the slot and the cleared strips aren't read here, they move it
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const observer = new ResizeObserver(() => placeShutNow())
    observer.observe(canvas)
    placeShutNow()
    return () => observer.disconnect()
  }, [standing, besideShut, clearLeft, clearTop])

  // Before the rooms: a house left with none is told to shut, not to redraw.
  useEffect(() => {
    stageRef.current?.stand(standing)
  }, [standing])

  // Any key or press finishes the opening, and still does whatever else it does.
  // Not the one that started it: Escape closing the dialog is still on its way
  // up to the window as this starts to listen.
  useEffect(() => {
    if (standing !== 'opening') return

    const listeningSince = performance.now()
    const finish = (event: Event) => {
      if (event.timeStamp > listeningSince) stageRef.current?.finishOpening()
    }
    window.addEventListener('keydown', finish)
    window.addEventListener('pointerdown', finish)
    return () => {
      window.removeEventListener('keydown', finish)
      window.removeEventListener('pointerdown', finish)
    }
  }, [standing])

  useEffect(() => {
    stageRef.current?.setReducedMotion(isReducedMotion)
  }, [isReducedMotion])

  const refreshLabelsNow = useEffectEvent(() => refreshLabels())
  const showView = useEffectEvent(() => {
    stageRef.current?.focus(shownView)
    if (shownView.kind !== 'house' || isDisplayHidden) lightRoom(null)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view isn't read here, its change is the trigger
  useEffect(() => showView(), [shownView])

  // After the view: a room on its way open keeps the plants it gains until last.
  useEffect(() => {
    stageRef.current?.show(rooms)
  }, [rooms])

  // biome-ignore lint/correctness/useExhaustiveDependencies: the labels are held in refs, and these are what changes them
  useEffect(() => refreshLabelsNow(), [rooms, areTagsShown])

  useEffect(() => {
    stageRef.current?.lightPlant(litPlantId)
  }, [litPlantId])

  useEffect(() => {
    stageRef.current?.clearLeft(clearLeft)
  }, [clearLeft])

  useEffect(() => {
    stageRef.current?.clearTop(clearTop)
  }, [clearTop])

  return (
    <div
      className="absolute inset-0"
      onPointerDownCapture={() => {
        isClosingPressRef.current = isOverlayOpen()
      }}
      onPointerLeave={() => lightRoom(null)}
      data-view={shownView.kind}
    >
      <Link
        to={listForNow(shownView)}
        state={FROM_HOUSE}
        inert={standing !== 'open'}
        className="skip-link absolute top-0 z-20 px-3.5 py-1.5 rounded-full bg-paper text-xs font-extrabold text-emerald no-underline transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
        style={{ left: clearLeft, top: clearTop }}
      >
        Skip the drawing: list rooms and plants
      </Link>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={openedRoom ? `${openedRoom.name}, ${pluralize(openedRoom.plantCount, 'plant')}` : 'Your house'}
        aria-hidden={!isOpen || undefined}
        data-drawn={drawn === 'nothing' ? undefined : drawn}
        className="block w-full h-full opacity-0"
      />
      <div
        ref={labelsRef}
        inert={areControlsHidden}
        className="house-overlay house-labels absolute inset-0 pointer-events-none"
        style={{ clipPath: `inset(${Math.max(0, clearTop - LABEL_HEADROOM_PX)}px 0 0 0)` }}
      >
        {rooms.map((room) => (
          <Fragment key={room.id}>
            <RoomLabel
              room={room}
              isMenuOpen={menuRoomId === room.id}
              onOpen={openRoom}
              onFocus={focusRoom}
              onPoint={lightRoom}
              onBlur={leaveLabels}
              onMenuOpen={holdForMenu}
              onElement={keepRoomLabel}
              onAddPlantElement={keepAddPlantButton}
              onNameElement={keepRoomButton}
            />
            {room.plants.length > 0 && (
              // biome-ignore lint/a11y/useSemanticElements: a room's plant buttons, not form controls; a fieldset is for a form
              <div role="group" aria-label={`${room.name}, ${needCareLabel(room)}`}>
                {room.plants.map(({ id, plant }) => (
                  <PlantLabel
                    key={id}
                    plant={plant}
                    hasDot={id === dotPlantId}
                    dotPulse={dotPulse}
                    onChoose={openPlant}
                    onFocus={focusPlant}
                    onPoint={lightRoomOf}
                    onBlur={leaveLabels}
                    onElement={keepPlantLabel}
                    onButton={keepPlantButton}
                  />
                ))}
              </div>
            )}
          </Fragment>
        ))}
        <Plot
          buttonRef={plotButtonRef}
          onElement={(element) => {
            plotElementRef.current = element
            stageRef.current?.placePlot(element)
          }}
          onHover={(isHovered) => stageRef.current?.hoverPlot(isHovered)}
          onFocus={() => lightRoom(null)}
          onChoose={addSpaceFromPlot}
        />
      </div>
      <AnimatePresence>
        {areTagsShown && openedRoom && (
          <motion.div
            key={openedRoom.id}
            className="absolute inset-0 pointer-events-none"
            exit={{ opacity: 0, transition: TRANSITION.quickExit }}
          >
            <AnimatePresence>
              {openedRoom.plants.map(({ id, plant }) => (
                <PlantTag
                  key={id}
                  plant={plant}
                  isShown={openedRoom.plants.length <= MOST_TAGS || id === litPlantId}
                  hasDot={id === dotPlantId}
                  onElement={keepPlantTag}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <TurnButtons
        isHidden={areControlsHidden}
        {...view}
        onTurn={(direction) => stageRef.current?.turnBy(direction)}
        onTilt={(direction) => stageRef.current?.tiltBy(direction)}
        onReset={() => stageRef.current?.resetView()}
      />
    </div>
  )
}
