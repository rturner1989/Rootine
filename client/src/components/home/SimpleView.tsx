import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { ValidationError } from '../../errors/ValidationError'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useArchiveSpace, useUpdateSpace } from '../../hooks/useSpaces'
import type { Space } from '../../types/space'
import { attempt } from '../../utils/attempt'
import { PAGE_HEADING_ID, roomHeadingId } from '../../utils/homeHeadings'
import type { HomeRoom } from '../../utils/homeRooms'
import { COLLAPSE } from '../../utils/motion'
import { formatSpaceName } from '../../utils/spaceIcons'
import ArchivedSpaces from '../spaces/ArchivedSpaces'
import DeleteSpaceDialog from '../spaces/DeleteSpaceDialog'
import SpaceFormDialog from '../spaces/SpaceFormDialog'
import Action from '../ui/Action'
import Emphasis from '../ui/Emphasis'
import Heading from '../ui/Heading'
import Room from './Room'

type SpaceDialog = { kind: 'edit' | 'delete'; space: Space; isOpen: boolean; key: number }

function goToRoom(spaceId: number): void {
  const heading = document.getElementById(roomHeadingId(spaceId))
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}

export type SimpleViewProps = { rooms: HomeRoom[] }

export default function SimpleView({ rooms }: SimpleViewProps) {
  const location = useLocation()
  const toast = useToast()
  const { open: openAddSpace } = useAddSpace()
  const updateSpace = useUpdateSpace()
  const archiveSpace = useArchiveSpace()
  // Kept through the closing animation; the key gives each opening a fresh form.
  const [dialog, setDialog] = useState<SpaceDialog | null>(null)
  const restoredIdRef = useRef<number | null>(null)
  const removedIdsRef = useRef(new Set<number>())

  function openDialog(kind: SpaceDialog['kind'], space: Space): void {
    setDialog((previous) => ({ kind, space, isOpen: true, key: (previous?.key ?? 0) + 1 }))
  }

  function closeDialog(): void {
    setDialog((previous) => previous && { ...previous, isOpen: false })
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

      const goneRoom = document.getElementById(roomHeadingId(removedId))?.closest('section')
      const focused = document.activeElement
      if (focused === document.body || goneRoom?.contains(focused)) document.getElementById(PAGE_HEADING_ID)?.focus()
      removedIdsRef.current.delete(removedId)
    }
  }, [rooms])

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
                onEdit={(space) => openDialog('edit', space)}
                onArchive={archive}
                onDelete={(space) => openDialog('delete', space)}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="plant-tile-grid mb-7">
          <Action
            variant="unstyled"
            onClick={openAddSpace}
            className="dashed-add flex flex-col items-center justify-center gap-2 h-[134px] rounded-md bg-paper/45 text-[11px] font-extrabold uppercase tracking-[0.08em] text-emerald"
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
        key={`edit-${dialog?.key}`}
        open={dialog?.kind === 'edit' && dialog.isOpen}
        onClose={closeDialog}
        onEdit={async (id, payload) => {
          await updateSpace.mutateAsync({ id, ...payload })
        }}
        space={dialog?.space}
        existingNames={new Set(rooms.map((room) => room.space.name))}
      />
      <DeleteSpaceDialog
        key={`delete-${dialog?.key}`}
        space={dialog?.space ?? null}
        open={dialog?.kind === 'delete' && dialog.isOpen}
        onClose={closeDialog}
        onDeleted={(space) => {
          removedIdsRef.current.add(space.id)
        }}
      />
    </div>
  )
}
