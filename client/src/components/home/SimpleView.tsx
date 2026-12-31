import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, type Ref, type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useDialogTarget } from '../../hooks/useDialogTarget'
import { useRoomChanges } from '../../hooks/useRoomChanges'
import type { Plant } from '../../types/plant'
import { isFocusLostOrIn, isFocusWaitingIn } from '../../utils/focus'
import type { HomeRoom } from '../../utils/home/rooms'
import { keepElement } from '../../utils/keepElement'
import { COLLAPSE } from '../../utils/motion'
import DeletePlantDialog from '../plants/DeletePlantDialog'
import EditPlantDialog from '../plants/EditPlantDialog'
import ArchivedSpaces from '../spaces/ArchivedSpaces'
import ArchivedSpacesDialog from '../spaces/ArchivedSpacesDialog'
import Action from '../ui/Action'
import NoRooms from './NoRooms'
import Room from './Room'
import ShutHouse from './ShutHouse'

type PlantDialog = { kind: 'edit-plant' | 'delete-plant'; plant: Plant }

type MovedPlant = { plantId: number; fromSpaceId: number; toSpaceId: number }

function goTo(heading: HTMLElement | undefined): void {
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}

// A moved plant's old tile can still be fading in the room it left while its
// new one is on the page, so a tile's menu is kept by room and plant.
function tileKey(spaceId: number, plantId: number): string {
  return `${spaceId}:${plantId}`
}

// A room's own menu edits, archives and deletes it (SpaceActionsContext); this
// view keeps its plant dialogs and its own rules for where focus lands.
// headingRef: Home's hold on the page heading, which this view draws when it
// has no rooms; focusHeading puts focus on the page heading wherever it is drawn.
// notice: why this view is standing in for the house, if it is. arrivals: the
// navigations whose room has been gone to, in either view.
export type SimpleViewProps = {
  notice: ReactNode
  arrivals: RefObject<Set<string>>
  rooms: HomeRoom[]
  headingRef: Ref<HTMLHeadingElement>
  focusHeading: () => void
}

export default function SimpleView({ notice, arrivals, rooms, headingRef, focusHeading }: SimpleViewProps) {
  const location = useLocation()
  const { open: openAddSpace } = useAddSpace()
  const plantDialog = useDialogTarget<PlantDialog>()
  const [isArchivedOpen, setIsArchivedOpen] = useState(false)
  const restoredIdRef = useRef<number | null>(null)
  const [movedPlant, setMovedPlant] = useState<MovedPlant | null>(null)
  const roomElements = useRef(new Map<number, HTMLElement>())
  const roomHeadings = useRef(new Map<number, HTMLElement>())
  const plantMenus = useRef(new Map<string, HTMLElement>())

  // Once per navigation, so a later refresh doesn't pull the page back. An
  // address naming no room listed here does nothing, and nor does one already
  // gone to when this view takes the house's place. Back to an earlier room goes
  // there. The key is kept, not a flag, for Strict Mode's second run of the effect.
  const seenKeyRef = useRef<string | null>(null)
  const arriveAtRoom = useEffectEvent(() => {
    if (seenKeyRef.current === location.key) return

    const wasGoneTo = seenKeyRef.current === null && arrivals.current.has(location.key)
    seenKeyRef.current = location.key
    arrivals.current.add(location.key)
    if (wasGoneTo) return

    const wanted = Number(new URLSearchParams(location.search).get('space_id'))
    if (rooms.some((room) => room.space.id === wanted)) goTo(roomHeadings.current.get(wanted))
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the navigation isn't read, its change is the trigger
  useEffect(() => arriveAtRoom(), [location.key])

  // Restoring, archiving and deleting all remove the control that held focus.
  // It follows a restored room to its heading, the last one restored, once their
  // dialog has closed; for one that has gone it goes to the page's heading, unless
  // it has moved on by itself. A room leaving is still fading out, so its element
  // is still there to ask.
  useEffect(() => {
    const restoredId = restoredIdRef.current
    if (isArchivedOpen || !restoredId || !rooms.some((room) => room.space.id === restoredId)) return

    goTo(roomHeadings.current.get(restoredId))
    restoredIdRef.current = null
  }, [rooms, isArchivedOpen])

  useRoomChanges(
    rooms.map((room) => room.space.id),
    ({ removed }) => {
      const isFocusGoing = removed.some((spaceId) => isFocusLostOrIn(roomElements.current.get(spaceId) ?? null))
      if (isFocusGoing) focusHeading()
    },
  )

  // Focus follows a plant to its menu in the room it moved to, once the list
  // shows it there. The old tile may still be fading out, so the menu is kept
  // by room. Focus waiting in the old room is on that tile or, once the tile
  // has gone, on the room's heading; it is on <main> if the tile went before the
  // dialog closed. The page scrolls only for the keyboard, which needs to see
  // where it is; a mouse user's page stays where they left it.
  useEffect(() => {
    if (!movedPlant) return

    const { plantId, fromSpaceId, toSpaceId } = movedPlant
    const newRoom = rooms.find((room) => room.space.id === toSpaceId)
    if (!newRoom?.plants.some((plant) => plant.id === plantId)) return

    const oldMenu = plantMenus.current.get(tileKey(fromSpaceId, plantId)) ?? null
    const oldHeading = roomHeadings.current.get(fromSpaceId) ?? null
    const isWaiting = isFocusWaitingIn(oldMenu, oldHeading)
    const menu = plantMenus.current.get(tileKey(toSpaceId, plantId))
    if (isWaiting && menu) {
      menu.focus({ preventScroll: true })
      if (menu.matches(':focus-visible')) menu.scrollIntoView({ block: 'nearest' })
    }
    setMovedPlant(null)
  }, [rooms, movedPlant])

  // The list can be slow, or fail to refresh. Whatever the person does next
  // ends the wait, so focus never leaves them for the plant later on.
  useEffect(() => {
    if (!movedPlant) return

    const stopWaiting = () => setMovedPlant(null)
    document.addEventListener('pointerdown', stopWaiting)
    document.addEventListener('keydown', stopWaiting)
    document.addEventListener('wheel', stopWaiting, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', stopWaiting)
      document.removeEventListener('keydown', stopWaiting)
      document.removeEventListener('wheel', stopWaiting)
    }
  }, [movedPlant])

  function keepRoomHeading(spaceId: number, element: HTMLElement | null) {
    keepElement(roomHeadings.current, spaceId, element)
  }

  function keepPlantMenu(plant: Plant, element: HTMLElement | null) {
    keepElement(plantMenus.current, tileKey(plant.space_id, plant.id), element)
  }

  const openArchived = () => setIsArchivedOpen(true)

  function renderEmpty() {
    return (
      <ShutHouse isLit>
        <NoRooms
          headingRef={headingRef}
          onOpenArchived={openArchived}
          explanation="Add your first space, then the plants that live in it. Every space you add is listed here with its plants."
        />
      </ShutHouse>
    )
  }

  function renderRooms() {
    return (
      <>
        <AnimatePresence initial={false}>
          {rooms.map((room) => (
            <motion.div
              key={room.space.id}
              ref={(element) => {
                keepElement(roomElements.current, room.space.id, element)
                return () => keepElement(roomElements.current, room.space.id, null)
              }}
              {...COLLAPSE}
            >
              <Room
                room={room}
                onEditPlant={(plant) => plantDialog.open({ kind: 'edit-plant', plant })}
                onDeletePlant={(plant) => plantDialog.open({ kind: 'delete-plant', plant })}
                onHeadingElement={keepRoomHeading}
                onPlantMenuElement={keepPlantMenu}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="plant-tile-grid mb-7">
          <Action
            variant="unstyled"
            onClick={openAddSpace}
            className="dashed-add flex flex-col items-center justify-center gap-2 h-[248px] rounded-md bg-paper/45 text-[11px] font-extrabold uppercase tracking-[0.08em] text-emerald"
          >
            <FontAwesomeIcon icon={faPlus} className="w-4 h-4" aria-hidden="true" />
            Add a space
          </Action>
        </div>
      </>
    )
  }

  // Nothing until a plant's dialog is first opened; after that the dialog keeps
  // its plant through its closing animation.
  function renderPlantDialogs() {
    const { dialog } = plantDialog
    if (!dialog) return null

    const { plant } = dialog
    return (
      <>
        <EditPlantDialog
          key={`edit-plant-${dialog.key}`}
          plant={plant}
          open={dialog.kind === 'edit-plant' && dialog.isOpen}
          onClose={plantDialog.close}
          onSaved={(saved) => {
            if (plantDialog.wasDismissed() || saved.space_id === plant.space_id) return

            setMovedPlant({ plantId: saved.id, fromSpaceId: plant.space_id, toSpaceId: saved.space_id })
          }}
        />
        <DeletePlantDialog
          key={`delete-plant-${dialog.key}`}
          plant={plant}
          open={dialog.kind === 'delete-plant' && dialog.isOpen}
          onClose={plantDialog.close}
        />
      </>
    )
  }

  return (
    <div className="flex flex-col min-w-0">
      <AnimatePresence initial={false}>
        {notice && (
          <motion.div key="notice" {...COLLAPSE}>
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
      {rooms.length === 0 ? renderEmpty() : renderRooms()}

      {rooms.length > 0 && <ArchivedSpaces onOpen={openArchived} />}
      <ArchivedSpacesDialog
        open={isArchivedOpen}
        onClose={() => setIsArchivedOpen(false)}
        onRestored={(space) => {
          restoredIdRef.current = space.id
        }}
      />

      {renderPlantDialogs()}
    </div>
  )
}
