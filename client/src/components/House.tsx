import { useReducedMotionConfig } from 'motion/react'
import { Fragment, type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAddSpace } from '../hooks/useAddSpace'
import { useRoomChanges } from '../hooks/useRoomChanges'
import type { FocusView, Labels, PointedAt, Stage, ViewState } from '../scene/stage'
import type { Space } from '../types/space'
import { isFocusLostOrIn, isFocusWaitingIn } from '../utils/focus'
import type { HouseRoom } from '../utils/house/rooms'
import { type HouseView, LABEL_HEADROOM_PX } from '../utils/house/view'
import { pluralize } from '../utils/pluralize'
import PlantLabel from './house/PlantLabel'
import Plot from './house/Plot'
import RoomLabel from './house/RoomLabel'
import TurnButtons from './house/TurnButtons'

// clearLeft / clearTop: pixels on the left and top that the cards and the title
// cover; at rest the house fits below and right of them. isDisplayHidden: the
// labels and move buttons leave with the title and cards, before the stage moves.
// The space actions open Home's dialogs, which the Simple view shares.
// dotPlantId: the drawn plant whose pot wears the gold dot, if any; dotPulse
// goes up each time a medal is chosen, which pulses the dot. onFocusHeading
// puts focus on the page heading, when a room that held it goes; plantButtons
// is Home's map of the plant buttons drawn, to return focus to one.
export type HouseProps = {
  rooms: HouseRoom[]
  dotPlantId: number | null
  dotPulse: number
  clearLeft: number
  clearTop: number
  isDisplayHidden: boolean
  onFailed: () => void
  onEditSpace: (space: Space) => void
  onArchiveSpace: (space: Space) => void
  onDeleteSpace: (space: Space) => void
  view: HouseView
  onOpenView: (view: HouseView) => void
  onCloseView: () => void
  onFirstFrame: () => void
  onHeroHome: () => void
  onFocusHeading: () => void
  plantButtons: RefObject<Map<number, HTMLElement>>
}

function focusOf(view: HouseView): FocusView {
  if (view.kind === 'plant') return { kind: 'plant', plantId: view.plantId }

  return { kind: 'house' }
}

// Each label hands its element over through its ref as it mounts and takes it
// back as it unmounts, so the maps the stage reads always hold exactly the
// labels on the page.
function keep(elements: Map<number, HTMLElement>, id: number, element: HTMLElement | null) {
  if (element) elements.set(id, element)
  else elements.delete(id)
}

// Every plant in the room that needs care, then how many of those aren't drawn.
function needCareLabel(room: HouseRoom): string {
  const total = room.needCare
  const needCare = `${pluralize(total, 'plant')} ${total === 1 ? 'needs' : 'need'} care`
  if (room.moreDue === 0) return needCare

  return `${needCare}, ${room.moreDue} not shown`
}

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
  rooms,
  dotPlantId,
  dotPulse,
  clearLeft,
  clearTop,
  isDisplayHidden,
  onFailed,
  onEditSpace,
  onArchiveSpace,
  onDeleteSpace,
  view: shownView,
  onOpenView,
  onCloseView,
  onFirstFrame,
  onHeroHome,
  onFocusHeading,
  plantButtons,
}: HouseProps) {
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
  const [hasDrawn, setHasDrawn] = useState(false)
  const isPlantForward = shownView.kind === 'plant' || isDisplayHidden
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

  const fail = useEffectEvent(() => onFailed())
  const showLatest = useEffectEvent((stage: Stage) => {
    stage.setReducedMotion(isReducedMotion)
    stage.clearLeft(clearLeft)
    stage.clearTop(clearTop)
    stage.show(rooms)
    stage.placeLabels(labelElements.current)
    stage.placePlot(plotElementRef.current)
    stage.light(litRoomRef.current)
    stage.focus(focusOf(shownView))
  })
  const goBack = useEffectEvent(() => onCloseView())
  const reportFirstFrame = useEffectEvent(() => onFirstFrame())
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
    keep(labelElements.current.rooms, roomId, element)
  }

  function keepPlantLabel(plantId: number, element: HTMLElement | null) {
    keep(labelElements.current.plants, plantId, element)
  }

  function keepPlantButton(plantId: number, element: HTMLElement | null) {
    keep(plantButtons.current, plantId, element)
  }

  function keepAddPlantButton(roomId: number, element: HTMLElement | null) {
    keep(addPlantButtons.current, roomId, element)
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
  // waits for the first frame, when the labels have their places, so the
  // button's tooltip opens beside it.
  // Every navigation already handled: Back from a quick look returns to one.
  const arrivedAtRef = useRef(new Set<string>())
  const arriveAtRoom = useEffectEvent(() => {
    if (!hasDrawn || arrivedAtRef.current.has(location.key)) return

    arrivedAtRef.current.add(location.key)
    const wanted = Number(new URLSearchParams(location.search).get('space_id'))
    if (rooms.some((room) => room.id === wanted)) goToRoom(wanted)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the navigation and the first frame aren't read here, their change is the trigger
  useEffect(() => arriveAtRoom(), [location.key, hasDrawn])

  // A room that went (archived, deleted) took the focused control with it:
  // focus goes to the page's heading. A room that arrived takes focus when
  // nothing else has it; one added from the plot takes it once its dialog
  // has handed focus back to the plot.
  useRoomChanges(
    rooms.map((room) => room.id),
    ({ added, removed }) => {
      // An unmounting menu never says it closed, so a room that went with its
      // menu open would otherwise hold the light for good.
      if (menuRoomRef.current !== null && removed.includes(menuRoomRef.current)) {
        menuRoomRef.current = null
        setMenuRoomId(null)
      }
      if (removed.length > 0 && isFocusLostOrIn()) onFocusHeading()
      const [newest] = added.slice(-1)
      if (newest === undefined) return

      if (isAddingFromPlotRef.current && isAddSpaceOpen) {
        roomFromPlotRef.current = newest
        return
      }
      if (isFocusLostOrIn(plotButtonRef.current)) goToRoom(newest)
    },
  )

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
          onFirstFrame: () => {
            setHasDrawn(true)
            reportFirstFrame()
          },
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
    if (isPlantForward) lightRoom(null)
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
        className="skip-link absolute top-0 z-20 px-3.5 py-1.5 rounded-full bg-paper text-xs font-extrabold text-emerald no-underline transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
        style={{ left: clearLeft, top: clearTop }}
      >
        Skip the drawing: list rooms and plants
      </Link>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Your house"
        data-drawn={hasDrawn || undefined}
        className="block w-full h-full"
      />
      <div
        ref={labelsRef}
        inert={isPlantForward}
        className={`absolute inset-0 pointer-events-none transition-opacity duration-quick ease-enter ${isPlantForward ? 'opacity-0' : ''}`}
        style={{ clipPath: `inset(${Math.max(0, clearTop - LABEL_HEADROOM_PX)}px 0 0 0)` }}
      >
        {rooms.map((room) => (
          <Fragment key={room.id}>
            <RoomLabel
              room={room}
              isMenuOpen={menuRoomId === room.id}
              onEdit={onEditSpace}
              onArchive={onArchiveSpace}
              onDelete={onDeleteSpace}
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
        isHidden={isPlantForward}
        {...view}
        onTurn={(direction) => stageRef.current?.turnBy(direction)}
        onTilt={(direction) => stageRef.current?.tiltBy(direction)}
        onReset={() => stageRef.current?.resetView()}
      />
    </div>
  )
}
