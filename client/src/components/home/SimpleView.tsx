import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { ValidationError } from '../../errors/ValidationError'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useArchiveSpace, useUpdateSpace } from '../../hooks/useSpaces'
import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { attempt } from '../../utils/attempt'
import { PAGE_HEADING_ID, roomHeadingId } from '../../utils/home/headings'
import type { HomeRoom } from '../../utils/home/rooms'
import { COLLAPSE } from '../../utils/motion'
import { formatSpaceName } from '../../utils/spaceIcons'
import DeletePlantDialog from '../plants/DeletePlantDialog'
import EditPlantDialog from '../plants/EditPlantDialog'
import ArchivedSpaces from '../spaces/ArchivedSpaces'
import DeleteSpaceDialog from '../spaces/DeleteSpaceDialog'
import SpaceFormDialog from '../spaces/SpaceFormDialog'
import Action from '../ui/Action'
import Emphasis from '../ui/Emphasis'
import Heading from '../ui/Heading'
import Room from './Room'

type DialogTarget =
  | { kind: 'edit-space' | 'delete-space'; space: Space }
  | { kind: 'edit-plant' | 'delete-plant'; plant: Plant }

type HomeDialog = DialogTarget & { isOpen: boolean; key: number }

type MovedPlant = { plantId: number; fromSpaceId: number; toSpaceId: number }

function goToRoom(spaceId: number): void {
  const heading = document.getElementById(roomHeadingId(spaceId))
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}

function roomSection(spaceId: number): Element | null {
  return document.getElementById(roomHeadingId(spaceId))?.closest('section') ?? null
}

function tileMenu(spaceId: number, plantId: number): HTMLElement | null {
  const room = roomSection(spaceId)
  return room?.querySelector<HTMLElement>(`[data-plant-id="${plantId}"] [aria-haspopup="menu"]`) ?? null
}

// Focus is only moved for someone who hasn't moved on by themselves.
function isFocusLostOrIn(...places: (Element | null)[]): boolean {
  const focused = document.activeElement
  return focused === document.body || places.some((place) => place?.contains(focused))
}

export type SimpleViewProps = { rooms: HomeRoom[] }

export default function SimpleView({ rooms }: SimpleViewProps) {
  const location = useLocation()
  const toast = useToast()
  const { open: openAddSpace } = useAddSpace()
  const updateSpace = useUpdateSpace()
  const archiveSpace = useArchiveSpace()
  // Kept through the closing animation; the key gives each opening a fresh form.
  const [dialog, setDialog] = useState<HomeDialog | null>(null)
  const lastClosedKeyRef = useRef(0)
  const restoredIdRef = useRef<number | null>(null)
  const removedIdsRef = useRef(new Set<number>())
  const [movedPlant, setMovedPlant] = useState<MovedPlant | null>(null)
  const dialogSpace = dialog && 'space' in dialog ? dialog.space : null
  const dialogPlant = dialog && 'plant' in dialog ? dialog.plant : null

  function openDialog(target: DialogTarget): void {
    setDialog((previous) => ({ ...target, isOpen: true, key: (previous?.key ?? 0) + 1 }))
  }

  // Closes the dialog it was handed to and no other: one dismissed while saving
  // still asks to close when its answer arrives, by when another may be open.
  function closeDialog(): void {
    if (dialog) lastClosedKeyRef.current = Math.max(lastClosedKeyRef.current, dialog.key)
    setDialog((current) => (current && current.key === dialog?.key ? { ...current, isOpen: false } : current))
  }

  // Once per navigation, so a later refresh doesn't pull the page back. An
  // address naming no room listed here does nothing.
  const arriveAtRoom = useEffectEvent(() => {
    const wanted = Number(new URLSearchParams(location.search).get('space_id'))
    if (rooms.some((room) => room.space.id === wanted)) goToRoom(wanted)
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the navigation isn't read, its change is the trigger
  useEffect(() => arriveAtRoom(), [location.key])

  // Restoring, archiving and deleting all remove the control that held focus.
  // It follows a restored room to its heading; for one that has gone it goes
  // to the page's heading, unless it has moved on by itself.
  useEffect(() => {
    const isListed = (spaceId: number) => rooms.some((room) => room.space.id === spaceId)

    if (restoredIdRef.current && isListed(restoredIdRef.current)) {
      goToRoom(restoredIdRef.current)
      restoredIdRef.current = null
    }
    for (const removedId of removedIdsRef.current) {
      if (isListed(removedId)) continue

      if (isFocusLostOrIn(roomSection(removedId))) document.getElementById(PAGE_HEADING_ID)?.focus()
      removedIdsRef.current.delete(removedId)
    }
  }, [rooms])

  // Focus follows a plant to its menu in the room it moved to, once the list
  // shows it there. The old tile may still be fading out, so the menu is looked
  // for by room. Focus waiting in the old room is on that tile or, once the tile
  // has gone, on the room's heading; it is on <main> if the tile went before the
  // dialog closed. The page scrolls only for the keyboard, which needs to see
  // where it is; a mouse user's page stays where they left it.
  useEffect(() => {
    if (!movedPlant) return

    const { plantId, fromSpaceId, toSpaceId } = movedPlant
    const newRoom = rooms.find((room) => room.space.id === toSpaceId)
    if (!newRoom?.plants.some((plant) => plant.id === plantId)) return

    const oldHeading = document.getElementById(roomHeadingId(fromSpaceId))
    const isWaiting =
      isFocusLostOrIn(tileMenu(fromSpaceId, plantId), oldHeading) || document.activeElement?.tagName === 'MAIN'
    const menu = tileMenu(toSpaceId, plantId)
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

  // Awaited, not mutate's callbacks: those run only for the latest call, so
  // archiving a second room would drop what the server said about the first.
  async function archive(space: Space): Promise<void> {
    const displayName = formatSpaceName(space.name)
    const failure = await attempt(() => archiveSpace.mutateAsync(space.id))
    if (failure) {
      const refusal = failure.error instanceof ValidationError ? failure.error.message : null
      toast.error(refusal ?? `Couldn't archive ${displayName}`)
      return
    }
    removedIdsRef.current.add(space.id)
    toast.success(`${displayName} archived`, {
      meta: 'Its history is kept. Restore it from Archived spaces, under the rooms.',
    })
  }

  function renderEmpty() {
    return (
      <div className="flex flex-col items-start gap-2.5 max-w-[520px] pb-7">
        <Heading id={PAGE_HEADING_ID} tabIndex={-1} className="text-ink">
          Nobody's moved in <Emphasis>yet</Emphasis>
        </Heading>
        <p className="text-sm leading-normal text-ink-soft">
          Add your first space, then the plants that live in it. Every space you add is listed here with its plants.
        </p>
        <Action variant="flat-primary" onClick={openAddSpace}>
          Add your first space
        </Action>
      </div>
    )
  }

  function renderRooms() {
    return (
      <>
        <AnimatePresence initial={false}>
          {rooms.map((room) => (
            <motion.div key={room.space.id} {...COLLAPSE}>
              <Room
                room={room}
                onEdit={(space) => openDialog({ kind: 'edit-space', space })}
                onArchive={archive}
                onDelete={(space) => openDialog({ kind: 'delete-space', space })}
                onEditPlant={(plant) => openDialog({ kind: 'edit-plant', plant })}
                onDeletePlant={(plant) => openDialog({ kind: 'delete-plant', plant })}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="plant-tile-grid mb-7">
          <Action
            variant="unstyled"
            onClick={openAddSpace}
            className="dashed-add flex flex-col items-center justify-center gap-2 h-[150px] rounded-md bg-paper/45 text-[11px] font-extrabold uppercase tracking-[0.08em] text-emerald"
          >
            <FontAwesomeIcon icon={faPlus} className="w-4 h-4" aria-hidden="true" />
            Add a space
          </Action>
        </div>
      </>
    )
  }

  return (
    <div className="flex flex-col min-w-0">
      {rooms.length === 0 ? renderEmpty() : renderRooms()}

      <ArchivedSpaces
        onRestored={(space) => {
          restoredIdRef.current = space.id
        }}
      />

      <SpaceFormDialog
        key={`edit-space-${dialog?.key}`}
        open={dialog?.kind === 'edit-space' && dialog.isOpen}
        onClose={closeDialog}
        onEdit={async (id, payload) => {
          await updateSpace.mutateAsync({ id, ...payload })
        }}
        space={dialogSpace}
        existingNames={new Set(rooms.map((room) => room.space.name))}
      />
      <DeleteSpaceDialog
        key={`delete-space-${dialog?.key}`}
        space={dialogSpace}
        open={dialog?.kind === 'delete-space' && dialog.isOpen}
        onClose={closeDialog}
        onDeleted={(space) => {
          removedIdsRef.current.add(space.id)
        }}
      />
      <EditPlantDialog
        key={`edit-plant-${dialog?.key}`}
        plant={dialogPlant}
        open={dialog?.kind === 'edit-plant' && dialog.isOpen}
        onClose={closeDialog}
        onSaved={(saved) => {
          const wasDismissed = dialog !== null && lastClosedKeyRef.current >= dialog.key
          if (!dialogPlant || wasDismissed || saved.space_id === dialogPlant.space_id) return

          setMovedPlant({ plantId: saved.id, fromSpaceId: dialogPlant.space_id, toSpaceId: saved.space_id })
        }}
      />
      <DeletePlantDialog
        key={`delete-plant-${dialog?.key}`}
        plant={dialogPlant}
        open={dialog?.kind === 'delete-plant' && dialog.isOpen}
        onClose={closeDialog}
      />
    </div>
  )
}
