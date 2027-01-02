import { faPenToSquare, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion } from 'motion/react'
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useCare } from '../../hooks/useCare'
import { usePlantActions } from '../../hooks/usePlantActions'
import { plantQuery } from '../../hooks/usePlants'
import { usePrefetchOnIntent } from '../../hooks/usePrefetchOnIntent'
import { reactionLine } from '../../personality/narrator'
import type { CareType } from '../../types/careLog'
import type { Plant } from '../../types/plant'
import { careLine } from '../../utils/care/status'
import { TRANSITION } from '../../utils/motion'
import { HEALTH_LOOK } from '../../utils/plant/health'
import Action from '../ui/Action'
import Menu from '../ui/Menu'
import PlantPicture from './PlantPicture'

type TileAction = { careType: CareType; label: string; variant: 'primary' | 'quiet' }

// A held watering is not due, but the person may know better than the forecast.
function tileActions(plant: Plant): TileAction[] {
  const actions: TileAction[] = []
  if (plant.care_due.includes('water')) actions.push({ careType: 'watering', label: 'Water', variant: 'primary' })
  if (plant.care_due.includes('feed')) actions.push({ careType: 'feeding', label: 'Feed', variant: 'primary' })
  if (plant.left_to_rain) actions.push({ careType: 'watering', label: 'Water anyway', variant: 'quiet' })
  return actions
}

// to: the plant's page, which has the room in its address when a room is open.
// roomHeadingRef: the heading of the room the tile is in, where focus goes when
// the tile goes. onMenuElement: the Simple view's hold on the menu button, where
// focus lands after the plant moves room. isLit and onLight: an opened room's
// tiles light with their plants in its drawing.
export type PlantTileProps = {
  plant: Plant
  to: string
  roomHeadingRef: RefObject<HTMLHeadingElement | null>
  onMenuElement?: (plant: Plant, element: HTMLElement | null) => void
  isLit?: boolean
  onLight?: (plantId: number, isLit: boolean) => void
}

// The link is stretched over the tile and the buttons sit on top of it, so the
// whole tile opens the plant without a button inside a link.
export default function PlantTile({ plant, to, roomHeadingRef, onMenuElement, isLit, onLight }: PlantTileProps) {
  const tileRef = useRef<HTMLLIElement>(null)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const pressedRef = useRef<HTMLButtonElement | null>(null)
  const prefetchHandlers = usePrefetchOnIntent(plantQuery(plant.id))
  const { logCare, isOff, isLogging } = useCare(plant)
  const { editPlant, deletePlant } = usePlantActions()
  const health = HEALTH_LOOK[plant.health_state]
  const line = careLine(plant)
  const actions = tileActions(plant)
  const offered = actions.map((action) => action.label).join()

  // The pressed button leaves once its care is done, and takes the keyboard's
  // place on the page with it. Focus moves to the tile unless it has already
  // gone elsewhere. No scrolling: the tile may have moved, and a mouse press
  // must not drag the page after it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: what the tile offers isn't read, its change is the trigger
  useEffect(() => {
    const pressed = pressedRef.current
    if (!pressed) return

    pressedRef.current = null
    const focused = document.activeElement
    if (focused === pressed || focused === document.body) linkRef.current?.focus({ preventScroll: true })
  }, [offered])

  // A plant that is deleted takes its tile away, focus included. Layout
  // cleanup runs while the tile is still in the page, so it can be asked
  // whether it held focus; the focus waits for the update to finish, as moving
  // the room would drop it. A tile still in the page by then is staying:
  // StrictMode runs this for a tile that only moved. One moved to another room
  // may have focus in its new tile.
  useLayoutEffect(() => {
    const tile = tileRef.current
    return () => {
      if (!tile?.contains(document.activeElement)) return

      queueMicrotask(() => {
        const isFocusLost = document.activeElement === document.body
        if (!tile.isConnected && isFocusLost) roomHeadingRef.current?.focus({ preventScroll: true })
      })
    }
  }, [roomHeadingRef])

  // Only focus the keyboard would show: a press leaves focus on its button, and
  // that must not hold the light once the pointer has gone.
  function lightOnFocus(event: React.FocusEvent) {
    if (event.target.matches(':focus-visible')) onLight?.(plant.id, true)
  }

  // Opening the menu with the mouse takes focus out to its panel, which is drawn
  // outside the tile, while the pointer is still here.
  function unlightOnBlur(event: React.FocusEvent) {
    const tile = event.currentTarget
    if (!tile.contains(event.relatedTarget) && !tile.matches(':hover')) onLight?.(plant.id, false)
  }

  return (
    <li
      ref={tileRef}
      data-lit={isLit}
      onPointerEnter={() => onLight?.(plant.id, true)}
      onPointerLeave={() => onLight?.(plant.id, false)}
      onFocus={lightOnFocus}
      onBlur={unlightOnBlur}
      className={`plant-tile relative flex flex-col items-center gap-2 min-h-[248px] min-w-0 rounded-md bg-paper p-3 text-center ${
        plant.care_due.length > 0 ? 'plant-tile-due' : ''
      }`}
    >
      <PlantPicture plant={plant} />
      <Link
        ref={linkRef}
        to={to}
        aria-label={`${plant.nickname}, ${health.label.toLowerCase()}, ${line}`}
        {...prefetchHandlers}
        className="flex flex-1 flex-col items-center justify-start gap-1 w-full min-w-0 no-underline focus:outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-emerald"
      >
        <span className="font-display italic text-[19px] leading-tight text-ink w-full truncate">{plant.nickname}</span>
        <span className={`eyebrow-label ${health.textClass}`}>{health.label}</span>
        <span className="text-xs leading-[1.3] text-ink-soft">{line}</span>
      </Link>

      <div className="absolute top-1 right-1">
        <Menu label={`${plant.nickname} actions`}>
          <Menu.Trigger onElement={(element) => onMenuElement?.(plant, element)} />
          <Menu.Items>
            <Menu.Item icon={faPenToSquare} onClick={() => editPlant(plant)}>
              Edit plant
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item icon={faTrashCan} variant="danger" onClick={() => deletePlant(plant)}>
              Delete plant
            </Menu.Item>
          </Menu.Items>
        </Menu>
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-1.5 min-h-10">
        <AnimatePresence initial={false} mode="popLayout">
          {actions.map(({ careType, label, variant }) => {
            const isBusy = isLogging(careType)
            const isBlocked = isOff(careType)
            return (
              <motion.div
                key={label}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: TRANSITION.quickExit }}
                transition={TRANSITION.quick}
              >
                <Action
                  variant={variant}
                  aria-label={`${label} ${plant.nickname}`}
                  aria-disabled={isBlocked}
                  busy={isBusy}
                  onClick={(event) => {
                    if (isBlocked) return

                    pressedRef.current = event.currentTarget
                    logCare(careType, reactionLine(plant, careType))
                  }}
                  className={`${isBlocked ? 'cursor-default' : ''} ${isBlocked && !isBusy ? 'opacity-60' : ''}`}
                >
                  {label}
                </Action>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </li>
  )
}
