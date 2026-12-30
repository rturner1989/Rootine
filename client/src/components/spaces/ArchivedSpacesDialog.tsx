import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent, useId, useRef } from 'react'
import { useToast } from '../../context/ToastContext'
import { useSpaces, useUnarchiveSpace } from '../../hooks/useSpaces'
import type { Space } from '../../types/space'
import { attempt } from '../../utils/attempt'
import { keepElement } from '../../utils/keepElement'
import { COLLAPSE } from '../../utils/motion'
import { formatSpaceName } from '../../utils/spaceIcons'
import Action from '../ui/Action'
import Card from '../ui/Card'
import Dialog from '../ui/Dialog'

const TITLE = 'Archived spaces'

type ArchivedRowProps = {
  space: Space
  onRestored: (space: Space) => void
  onButtonElement: (button: HTMLElement | null) => void
}

// Each row restores through its own hook, so two at once don't share a result.
function ArchivedRow({ space, onRestored, onButtonElement }: ArchivedRowProps) {
  const { mutateAsync: unarchive, isPending, isSuccess } = useUnarchiveSpace()
  const toast = useToast()
  const displayName = formatSpaceName(space.name)
  // A restored row stays until the lists are back, with nothing left to do.
  const isDone = isPending || isSuccess

  async function restore() {
    if (isDone) return

    const failure = await attempt(() => unarchive(space.id))
    if (failure) {
      toast.error(`Couldn't restore ${displayName}`)
      return
    }
    toast.success(`Restored ${displayName}`)
    onRestored(space)
  }

  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="flex-1 min-w-0 truncate text-sm font-bold text-ink">{displayName}</span>
      <Action
        ref={onButtonElement}
        variant="quiet"
        onClick={restore}
        aria-disabled={isDone}
        aria-label={`Restore ${displayName}`}
        className="-mr-4"
      >
        Restore
      </Action>
    </div>
  )
}

export type ArchivedSpacesDialogProps = {
  open: boolean
  onClose: () => void
  onRestored?: (space: Space) => void
}

// Stays open after a restore, so several can go back at once, and closes itself
// with the last one.
export default function ArchivedSpacesDialog({ open, onClose, onRestored }: ArchivedSpacesDialogProps) {
  const { data: archivedSpaces } = useSpaces({ scope: 'archived' })
  const titleId = useId()
  const restoreButtons = useRef(new Map<number, HTMLElement>())
  const doneRef = useRef<HTMLButtonElement>(null)

  const isEmpty = archivedSpaces?.length === 0
  const closeWhenEmpty = useEffectEvent(onClose)
  useEffect(() => {
    if (open && isEmpty) closeWhenEmpty()
  }, [open, isEmpty])

  // Someone can go back to a restored row before the lists take it away.
  const leaveRowThatWent = useEffectEvent(() => {
    const spaceIds = archivedSpaces?.map(({ id }) => id) ?? []
    const isOnRowThatWent = [...restoreButtons.current].some(
      ([spaceId, button]) => button === document.activeElement && !spaceIds.includes(spaceId),
    )
    if (isOnRowThatWent) doneRef.current?.focus()
  })
  // biome-ignore lint/correctness/useExhaustiveDependencies: the list isn't read here, its change is the trigger
  useEffect(() => leaveRowThatWent(), [archivedSpaces])

  // The nearest row that is staying, the ones below first. Another restored row
  // may still be here, waiting for the lists, and would take focus with it.
  function buttonBeside(space: Space) {
    const spaces = archivedSpaces ?? []
    const index = spaces.findIndex(({ id }) => id === space.id)
    const nearestFirst = [...spaces.slice(index + 1), ...spaces.slice(0, index).reverse()]
    return nearestFirst
      .map(({ id }) => restoreButtons.current.get(id))
      .find((button) => button?.getAttribute('aria-disabled') === 'false')
  }

  // The row about to leave holds focus, which moves to its neighbour, unless
  // the person has already moved on to another.
  function handleRestored(space: Space) {
    if (document.activeElement === restoreButtons.current.get(space.id)) {
      const target = buttonBeside(space) ?? doneRef.current
      target?.focus()
    }
    onRestored?.(space)
  }

  return (
    <Dialog open={open} onClose={onClose} title={TITLE} ariaLabelledBy={titleId}>
      <Card.Header divider={false}>
        <p id={titleId} className="text-lg font-extrabold text-ink pr-10">
          {TITLE}
        </p>
      </Card.Header>
      <Card.Body>
        <ul className="list-none m-0 p-0">
          <AnimatePresence initial={false}>
            {archivedSpaces?.map((space) => (
              <motion.li key={space.id} {...COLLAPSE} className="border-b border-mint last:border-b-0">
                <ArchivedRow
                  space={space}
                  onRestored={handleRestored}
                  onButtonElement={(button) => keepElement(restoreButtons.current, space.id, button)}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </Card.Body>
      <Card.Footer divider={false} className="flex justify-end gap-2.5">
        <Action ref={doneRef} onClick={onClose}>
          Done
        </Action>
      </Card.Footer>
    </Dialog>
  )
}
