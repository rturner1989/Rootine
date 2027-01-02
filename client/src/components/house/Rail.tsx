import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useSpaces } from '../../hooks/useSpaces'
import { roomFacts } from '../../utils/home/roomWords'
import { ROOM_PICTURE_PX, roomPictureUrl } from '../../utils/house/roomPictures'
import type { HouseRoom } from '../../utils/house/rooms'
import { keepElement } from '../../utils/keepElement'
import { COLLAPSE, FADE, TRANSITION } from '../../utils/motion'
import { pluralize } from '../../utils/pluralize'
import Action from '../ui/Action'

export type RailProps = {
  rooms: HouseRoom[]
  openRoomId: number
  onStep: (roomId: number) => void
  onOpenArchived: () => void
}

function tileLabel({ name, space, plantCount, needCare }: HouseRoom): string {
  const facts = `${name}, ${roomFacts(space, plantCount)}`
  return needCare > 0 ? `${facts}, needs care` : facts
}

// From one room's tile to the next: the tile's height (rail-tile) and the gap below.
const TILE_STEP_PX = 78

// One line, so every tile is the same height and the pictures keep an even pace.
function TileName({ children }: { children: string }) {
  return <span className="truncate text-center text-[11px] font-bold leading-[1.3]">{children}</span>
}

// Every room in house order, beside the one that is open. Add a space stays on
// top while the rooms, and Archived after them, scroll under it. The open room's
// frame travels from tile to tile in the time the camera takes between the rooms.
export default function Rail({ rooms, openRoomId, onStep, onOpenArchived }: RailProps) {
  const { open: openAddSpace } = useAddSpace()
  const { data: archivedSpaces } = useSpaces({ scope: 'archived' })
  const archivedCount = archivedSpaces?.length ?? 0
  const hasArchived = archivedCount > 0
  const openIndex = rooms.findIndex((room) => room.id === openRoomId)
  const listRef = useRef<HTMLDivElement>(null)
  const tiles = useRef(new Map<number, HTMLElement>())
  const addSpaceRef = useRef<HTMLButtonElement>(null)
  const archivedRef = useRef<HTMLButtonElement>(null)
  const hasArchivedRef = useRef(false)

  // By the list's own scroll: scrollIntoView would move the page as well.
  useEffect(() => {
    const list = listRef.current
    const tile = tiles.current.get(openRoomId)
    if (!list || !tile) return

    const shown = list.getBoundingClientRect()
    const { top, bottom } = tile.getBoundingClientRect()
    if (top < shown.top) list.scrollTop -= shown.top - top
    if (bottom > shown.bottom) list.scrollTop += bottom - shown.bottom
  }, [openRoomId])

  // The last archived space restored takes its tile with it. The dialog closes by
  // itself then and hands focus back to the tile, which is still on its way out.
  function passFocusOn() {
    if (hasArchivedRef.current || document.activeElement !== archivedRef.current) return

    addSpaceRef.current?.focus({ preventScroll: true })
  }
  const leaveTile = useEffectEvent(passFocusOn)
  useEffect(() => {
    hasArchivedRef.current = hasArchived
    leaveTile()
  }, [hasArchived])

  return (
    <nav aria-label="Rooms" className="flex h-full flex-col gap-1.5 p-0.5">
      <Action ref={addSpaceRef} variant="unstyled" onClick={openAddSpace} className="rail-tile dashed-add text-emerald">
        <span className="flex h-10 items-center justify-center">
          <FontAwesomeIcon icon={faPlus} className="w-4 h-4" />
        </span>
        <TileName>Add space</TileName>
      </Action>
      <span aria-hidden="true" className="mx-2.5 my-0.5 h-px shrink-0 bg-paper-edge" />
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto p-0.5 scroll-smooth motion-reduce:scroll-auto [scrollbar-width:none]"
      >
        <ul className="relative m-0 list-none p-0">
          <motion.li
            aria-hidden="true"
            initial={false}
            animate={{ y: openIndex * TILE_STEP_PX }}
            transition={TRANSITION.expressive}
            className="rail-frame"
          />
          <AnimatePresence initial={false}>
            {rooms.map((room) => (
              <motion.li key={room.id} {...COLLAPSE}>
                <div className="pb-1.5">
                  <Action
                    ref={(tile: HTMLElement | null) => keepElement(tiles.current, room.id, tile)}
                    variant="unstyled"
                    onClick={() => onStep(room.id)}
                    aria-label={tileLabel(room)}
                    aria-current={room.id === openRoomId ? 'true' : undefined}
                    className="rail-tile text-ink-soft"
                  >
                    <span className="relative block h-10">
                      <img src={roomPictureUrl(room.kind)} alt="" {...ROOM_PICTURE_PX} className="mx-auto block" />
                      <AnimatePresence initial={false}>
                        {room.needCare > 0 && (
                          <motion.span
                            key="dot"
                            {...FADE}
                            className="absolute top-0 right-2 h-[9px] w-[9px] rounded-full bg-coral ring-1 ring-coral-edge"
                          />
                        )}
                      </AnimatePresence>
                    </span>
                    <TileName>{room.name}</TileName>
                  </Action>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <AnimatePresence initial={false}>
          {hasArchived && (
            <motion.div key="archived" {...COLLAPSE}>
              <Action
                ref={archivedRef}
                variant="unstyled"
                onClick={onOpenArchived}
                onFocus={passFocusOn}
                aria-haspopup="dialog"
                aria-label={pluralize(archivedCount, 'archived space')}
                className="rail-tile text-ink-soft"
              >
                <span className="flex h-10 items-center justify-center font-display italic text-lg">
                  {archivedCount}
                </span>
                <TileName>Archived</TileName>
              </Action>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  )
}
