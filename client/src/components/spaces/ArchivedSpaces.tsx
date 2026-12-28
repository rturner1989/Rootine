import { AnimatePresence, motion } from 'motion/react'
import { useId, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useSpaces, useUnarchiveSpace } from '../../hooks/useSpaces'
import type { Space } from '../../types/space'
import { attempt } from '../../utils/attempt'
import { COLLAPSE } from '../../utils/motion'
import { formatSpaceName } from '../../utils/spaceIcons'
import Action from '../ui/Action'
import Card from '../ui/Card'

type ArchivedRowProps = { space: Space; onRestored?: (space: Space) => void }

// Each row restores through its own hook, so two at once don't share a result.
function ArchivedRow({ space, onRestored }: ArchivedRowProps) {
  const { mutateAsync: unarchive, isPending } = useUnarchiveSpace()
  const toast = useToast()
  const displayName = formatSpaceName(space.name)

  async function restore() {
    if (isPending) return

    const failure = await attempt(() => unarchive(space.id))
    if (failure) {
      toast.error(`Couldn't restore ${displayName}`)
      return
    }
    toast.success(`Restored ${displayName}`)
    onRestored?.(space)
  }

  return (
    <Card variant="paper-warm" className="mt-2 flex-row items-center gap-3 px-3 py-2">
      <span className="flex-1 min-w-0 truncate text-sm font-bold text-ink">{displayName}</span>
      <Action variant="quiet" onClick={restore} aria-disabled={isPending} aria-label={`Restore ${displayName}`}>
        Restore
      </Action>
    </Card>
  )
}

export type ArchivedSpacesProps = {
  onRestored?: (space: Space) => void
}

export default function ArchivedSpaces({ onRestored }: ArchivedSpacesProps) {
  const { data: archivedSpaces = [] } = useSpaces({ scope: 'archived' })
  const [expanded, setExpanded] = useState(false)
  const listId = useId()

  return (
    <AnimatePresence initial={false}>
      {archivedSpaces.length > 0 && (
        <motion.section key="archived" aria-label="Archived spaces" className="flex flex-col items-start" {...COLLAPSE}>
          <Action
            variant="flat"
            onClick={() => setExpanded((previous) => !previous)}
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
          >
            Archived spaces · {archivedSpaces.length}
          </Action>

          <AnimatePresence initial={false}>
            {expanded && (
              <motion.ul key="list" id={listId} className="list-none m-0 p-0 w-full max-w-[420px]" {...COLLAPSE}>
                <AnimatePresence initial={false}>
                  {archivedSpaces.map((space) => (
                    <motion.li key={space.id} {...COLLAPSE}>
                      <ArchivedRow space={space} onRestored={onRestored} />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
            )}
          </AnimatePresence>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
