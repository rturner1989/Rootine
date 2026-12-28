import { useReducedMotionConfig } from 'motion/react'
import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Labels, PointedAt, Stage, ViewState } from '../scene/stage'
import type { HouseRoom } from '../utils/house/rooms'
import { pluralize } from '../utils/pluralize'
import PlantLabel from './house/PlantLabel'
import RoomLabel from './house/RoomLabel'
import TurnButtons from './house/TurnButtons'

// clearLeft: pixels on the left that the cards cover; the house fits to their right.
export type HouseProps = {
  rooms: HouseRoom[]
  clearLeft: number
  onFailed: () => void
}

// Each label hands its element over through its ref as it mounts and takes it
// back as it unmounts, so the maps the stage reads always hold exactly the
// labels on the page.
function keep(elements: Map<number, HTMLElement>, id: number, element: HTMLElement | null) {
  if (element) elements.set(id, element)
  else elements.delete(id)
}

function needCareLabel(count: number): string {
  return `${pluralize(count, 'plant')} ${count === 1 ? 'needs' : 'need'} care`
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
export default function House({ rooms, clearLeft, onFailed }: HouseProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const labelElements = useRef<Labels>({ rooms: new Map(), plants: new Map() })
  const litRoomRef = useRef<number | null>(null)
  const [hasDrawn, setHasDrawn] = useState(false)
  const [view, setView] = useState<ViewState>({
    turned: false,
    atLeft: false,
    atRight: false,
    atAbove: false,
    atLevel: false,
  })
  const isReducedMotion = useReducedMotionConfig() ?? false
  const navigate = useNavigate()
  const roomOfPlant = new Map(rooms.flatMap((room) => room.plants.map((plant) => [plant.id, room.id] as const)))

  // Pointer moves and focus moves both land here, so whichever moved last
  // decides the lit room: a pointer resting on one room never takes the light
  // back from the room the keyboard has tabbed into.
  function lightRoom(roomId: number | null) {
    if (roomId === litRoomRef.current) return

    litRoomRef.current = roomId
    stageRef.current?.light(roomId)
  }

  // Every way of choosing a plant (its button, Enter, Space, a click in the
  // drawing) lands here.
  function openPlant(plantId: number) {
    navigate(`/plants/${plantId}`)
  }

  const fail = useEffectEvent(() => onFailed())
  const showLatest = useEffectEvent((stage: Stage) => {
    stage.setReducedMotion(isReducedMotion)
    stage.clearLeft(clearLeft)
    stage.show(rooms)
    stage.placeLabels(labelElements.current)
  })
  const choosePlant = useEffectEvent((plantId: number) => openPlant(plantId))
  const pointAt = useEffectEvent((pointed: PointedAt) => lightRoom(pointed.roomId))

  function keepRoomLabel(roomId: number, element: HTMLElement | null) {
    keep(labelElements.current.rooms, roomId, element)
  }

  function keepPlantLabel(plantId: number, element: HTMLElement | null) {
    keep(labelElements.current.plants, plantId, element)
  }

  // Focus moving between labels changes where a focused one is kept, even
  // within one room, so the stage places them again.
  function refreshLabels() {
    stageRef.current?.placeLabels(labelElements.current)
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
          onFirstFrame: () => setHasDrawn(true),
          onLost: fail,
          onPoint: pointAt,
          onChoosePlant: choosePlant,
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

  useEffect(() => {
    stageRef.current?.clearLeft(clearLeft)
  }, [clearLeft])

  return (
    <div className="absolute inset-0" onPointerLeave={() => lightRoom(null)}>
      <Link
        to="/"
        state={{ focusHeading: true }}
        className="absolute top-0 z-20 px-3.5 py-1.5 rounded-full bg-paper text-xs font-extrabold text-emerald no-underline opacity-0 pointer-events-none transition-opacity focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
        style={{ left: clearLeft }}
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
      <div ref={labelsRef} className="absolute inset-0 pointer-events-none [clip-path:inset(-48px_0_0_0)]">
        {rooms.map((room) => (
          <Fragment key={room.id}>
            <RoomLabel room={room} onElement={keepRoomLabel} />
            {room.plants.length > 0 && (
              // biome-ignore lint/a11y/useSemanticElements: a room's plant buttons, not form controls; a fieldset is for a form
              <div role="group" aria-label={`${room.name}, ${needCareLabel(room.plants.length)}`}>
                {room.plants.map(({ id, plant }) => (
                  <PlantLabel
                    key={id}
                    plant={plant}
                    onChoose={openPlant}
                    onFocus={focusPlant}
                    onPoint={lightRoomOf}
                    onBlur={leaveLabels}
                    onElement={keepPlantLabel}
                  />
                ))}
              </div>
            )}
          </Fragment>
        ))}
      </div>
      <TurnButtons
        {...view}
        onTurn={(direction) => stageRef.current?.turnBy(direction)}
        onTilt={(direction) => stageRef.current?.tiltBy(direction)}
        onReset={() => stageRef.current?.resetView()}
      />
    </div>
  )
}
