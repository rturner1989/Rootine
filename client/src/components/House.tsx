import { useReducedMotionConfig } from 'motion/react'
import { Fragment, type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAddSpace } from '../hooks/useAddSpace'
import { useRoomChanges } from '../hooks/useRoomChanges'
import type { FocusView, Labels, PointedAt, Stage, ViewState } from '../scene/stage'
import { isFocusLostOrIn, isFocusWaitingIn } from '../utils/focus'
import type { HouseRoom } from '../utils/house/rooms'
import type { HouseStanding } from '../utils/house/standing'
import { type HouseView, LABEL_HEADROOM_PX } from '../utils/house/view'
import { keepElement } from '../utils/keepElement'
import { pluralize } from '../utils/pluralize'
import PlantLabel from './house/PlantLabel'
import Plot from './house/Plot'
import RoomLabel from './house/RoomLabel'
import TurnButtons from './house/TurnButtons'

// clearLeft / clearTop: pixels on the left and top that the cards and the title
// cover; at rest the house fits below and right of them. isDisplayHidden: the
// labels and move buttons leave with the title and cards, before the stage moves.
// dotPlantId: the drawn plant whose pot wears the gold dot, if any; dotPulse
// goes up each time a medal is chosen, which pulses the dot. onFocusHeading
// puts focus on the page heading, when a room that held it goes; plantButtons
// is Home's map of the plant buttons drawn, to return focus to one.
// rooms is null until Home's lists are in. standing says what is drawn, and
// slotRef is the page's place for the shut house, shutRef that place and the words
// beside it, which may still be fading out as the house opens. besideShut says which
// words those are: when it changes the place may have moved, so it is measured
// again. onDrawn: what the drawing shows from now on; onOpened: an opening has finished.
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
  onFailed: () => void
  view: HouseView
  onOpenView: (view: HouseView) => void
  onCloseView: () => void
  onDrawn: (drawn: 'shut' | 'house') => void
  onOpened: () => void
  onHeroHome: () => void
  onFocusHeading: () => void
  plantButtons: RefObject<Map<number, HTMLElement>>
}

function focusOf(view: HouseView): FocusView {
  if (view.kind === 'plant') return { kind: 'plant', plantId: view.plantId }

  return { kind: 'house' }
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

// Checked on a throwaway canvas whose context is let go at once, so a browser
// without 3D never loads the 3D code and checks never pile up contexts.
function hasWebGL2(): boolean {
  const context = document.createElement('canvas').getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return Boolean(context)
}

// Starts the 3D code downloading beside Home's data, rather than after it. The
// house's own import() later joins this one; a failure is left for it to report.
export function preloadStage() {
  if (hasWebGL2()) loadStage().catch(() => {})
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
  onFailed,
  view: shownView,
  onOpenView,
  onCloseView,
  onDrawn,
  onOpened,
  onHeroHome,
  onFocusHeading,
  plantButtons,
}: HouseProps) {
  const rooms = knownRooms ?? NO_ROOMS
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const labelElements = useRef<Labels>({ rooms: new Map(), plants: new Map() })
  const litRoomRef = useRef<number | null>(null)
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
  const areControlsHidden = !isOpen || shownView.kind === 'plant' || isDisplayHidden
  const [view, setView] = useState<ViewState>({
    turned: false,
    atLeft: false,
    atRight: false,
    atAbove: false,
    atLevel: false,
  })
  const isReducedMotion = useReducedMotionConfig() ?? false
  const location = useLocation()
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

  const fail = useEffectEvent(() => onFailed())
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
    stage.focus(focusOf(shownView))
  })
  const goBack = useEffectEvent(() => onCloseView())
  const reportDrawn = useEffectEvent((next: 'shut' | 'house') => {
    setDrawn(next)
    onDrawn(next)
  })
  const reportOpened = useEffectEvent(() => onOpened())
  const reportHeroHome = useEffectEvent(() => onHeroHome())
  // Nothing in the drawing is chosen while the display elements leave: the
  // stage is still on the house, but a plant is already on its way forward.
  const choosePlant = useEffectEvent((plantId: number) => {
    if (!isDisplayHidden) openPlant(plantId)
  })
  const chooseAddSpace = useEffectEvent(() => {
    if (!isDisplayHidden) addSpaceFromPlot()
  })
  const pointAt = useEffectEvent((pointed: PointedAt) => lightRoom(pointed.roomId))

  function keepRoomLabel(roomId: number, element: HTMLElement | null) {
    keepElement(labelElements.current.rooms, roomId, element)
  }

  function keepPlantLabel(plantId: number, element: HTMLElement | null) {
    keepElement(labelElements.current.plants, plantId, element)
  }

  function keepPlantButton(plantId: number, element: HTMLElement | null) {
    keepElement(plantButtons.current, plantId, element)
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

  // Once per navigation, as on the Simple view: an address naming a room on
  // the house lights it and puts focus on it; any other id does nothing. It
  // waits for the open house, when the labels have their places, so the
  // button's tooltip opens beside it.
  // Every navigation already handled: Back from a quick look returns to one.
  const arrivedAtRef = useRef(new Set<string>())
  const arriveAtRoom = useEffectEvent(() => {
    if (!isOpen || arrivedAtRef.current.has(location.key)) return

    arrivedAtRef.current.add(location.key)
    const wanted = Number(new URLSearchParams(location.search).get('space_id'))
    if (rooms.some((room) => room.id === wanted)) goToRoom(wanted)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the navigation and the house opening aren't read here, their change is the trigger
  useEffect(() => arriveAtRoom(), [location.key, isOpen])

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
    if (newest === undefined) return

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

    if (!hasWebGL2()) {
      fail()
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
          onLost: fail,
          onPoint: pointAt,
          onChoosePlant: choosePlant,
          onChoosePlot: chooseAddSpace,
          onChooseBack: goBack,
          onHeroHome: reportHeroHome,
          onView: setView,
        })
        stageRef.current = stage
        showLatest(stage)
      })
      .catch(() => {
        if (!isCancelled) fail()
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
    const stage = stageRef.current
    if (!stage) return

    stage.show(rooms)
    stage.placeLabels(labelElements.current)
  }, [rooms])

  useEffect(() => {
    stageRef.current?.setReducedMotion(isReducedMotion)
  }, [isReducedMotion])

  const showView = useEffectEvent(() => {
    stageRef.current?.focus(focusOf(shownView))
    if (shownView.kind === 'plant' || isDisplayHidden) lightRoom(null)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view isn't read here, its change is the trigger
  useEffect(() => showView(), [shownView])

  useEffect(() => {
    stageRef.current?.clearLeft(clearLeft)
  }, [clearLeft])

  useEffect(() => {
    stageRef.current?.clearTop(clearTop)
  }, [clearTop])

  return (
    <div className="absolute inset-0" onPointerLeave={() => lightRoom(null)} data-view={shownView.kind}>
      <Link
        to="/"
        state={{ focusHeading: true }}
        inert={standing !== 'open'}
        className="skip-link absolute top-0 z-20 px-3.5 py-1.5 rounded-full bg-paper text-xs font-extrabold text-emerald no-underline transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
        style={{ left: clearLeft, top: clearTop }}
      >
        Skip the drawing: list rooms and plants
      </Link>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Your house"
        aria-hidden={!isOpen || undefined}
        data-drawn={drawn === 'nothing' ? undefined : drawn}
        className="block w-full h-full"
      />
      <div
        ref={labelsRef}
        inert={areControlsHidden}
        className={`absolute inset-0 pointer-events-none transition-opacity duration-quick ease-enter ${areControlsHidden ? 'opacity-0' : ''}`}
        style={{ clipPath: `inset(${Math.max(0, clearTop - LABEL_HEADROOM_PX)}px 0 0 0)` }}
      >
        {rooms.map((room) => (
          <Fragment key={room.id}>
            <RoomLabel
              room={room}
              isMenuOpen={menuRoomId === room.id}
              onFocus={focusRoom}
              onPoint={lightRoom}
              onBlur={leaveLabels}
              onMenuOpen={holdForMenu}
              onElement={keepRoomLabel}
              onAddPlantElement={keepAddPlantButton}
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
