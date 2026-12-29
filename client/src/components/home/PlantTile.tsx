import { faPenToSquare, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion } from 'motion/react'
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useCare } from '../../hooks/useCare'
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
import Spinner from '../ui/Spinner'
import PlantPicture from './PlantPicture'

type TileAction = { careType: CareType; label: string; variant: 'flat-primary' | 'quiet' }

// A held watering is not due, but the person may know better than the forecast.
function tileActions(plant: Plant): TileAction[] {
  const actions: TileAction[] = []
  if (plant.care_due.includes('water')) actions.push({ careType: 'watering', label: 'Water', variant: 'flat-primary' })
  if (plant.care_due.includes('feed')) actions.push({ careType: 'feeding', label: 'Feed', variant: 'flat-primary' })
  if (plant.left_to_rain) actions.push({ careType: 'watering', label: 'Water anyway', variant: 'quiet' })
  return actions
}

// roomHeadingRef: the heading of the room the tile is in, where focus goes
// when the tile is deleted. onMenuElement: the Simple view's hold on the menu
// button, where focus lands after the plant moves room.
export type PlantTileProps = {
  plant: Plant
  roomHeadingRef: RefObject<HTMLHeadingElement | null>
  onEdit: (plant: Plant) => void
  onDelete: (plant: Plant) => void
  onMenuElement: (plant: Plant, element: HTMLElement | null) => void
}

// The link is stretched over the tile and the buttons sit on top of it, so the
// whole tile opens the plant without a button inside a link.
export default function PlantTile({ plant, roomHeadingRef, onEdit, onDelete, onMenuElement }: PlantTileProps) {
  const tileRef = useRef<HTMLLIElement>(null)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const pressedRef = useRef<HTMLButtonElement | null>(null)
  const prefetchHandlers = usePrefetchOnIntent(plantQuery(plant.id))
  const { logCare, isOff, isLogging } = useCare(plant)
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

  return (
    <li
      ref={tileRef}
      className={`plant-tile relative flex flex-col items-center gap-2 min-h-[248px] min-w-0 rounded-md bg-paper p-3 text-center ${
        plant.care_due.length > 0 ? 'plant-tile-due' : ''
      }`}
    >
      <PlantPicture plant={plant} />
      <Link
        ref={linkRef}
        to={`/plants/${plant.id}`}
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
          <Menu.Trigger onElement={(element) => onMenuElement(plant, element)} />
          <Menu.Items>
            <Menu.Item icon={faPenToSquare} onClick={() => onEdit(plant)}>
              Edit plant
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item icon={faTrashCan} variant="danger" onClick={() => onDelete(plant)}>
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
                  aria-busy={isBusy}
                  onClick={(event) => {
                    if (isBlocked) return

                    pressedRef.current = event.currentTarget
                    logCare(careType, reactionLine(plant, careType))
                  }}
                  className={`relative ${isBlocked ? 'cursor-default' : ''} ${isBlocked && !isBusy ? 'opacity-60' : ''}`}
                >
                  <span className={isBusy ? 'invisible' : undefined}>{label}</span>
                  {isBusy && (
                    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
                      <Spinner size="sm" scheme="current" />
                    </span>
                  )}
                </Action>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </li>
  )
}
