import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useSpaces, useUnarchiveSpace } from '../../hooks/useSpaces'
import type { Space } from '../../types/space'
import { pluralize } from '../../utils/pluralize'
import { formatSpaceName, getSpaceEmoji } from '../../utils/spaceIcons'
import Action from '../ui/Action'
import Card from '../ui/Card'

export type ArchivedSpacesProps = {
  onRestored?: (space: Space) => void
}

export default function ArchivedSpaces({ onRestored }: ArchivedSpacesProps) {
  const { data: archivedSpaces = [] } = useSpaces({ scope: 'archived' })
  const unarchiveSpace = useUnarchiveSpace()
  const toast = useToast()
  const [expanded, setExpanded] = useState(false)
  const listId = useId()

  if (archivedSpaces.length === 0) return null

  function restore(space: Space) {
    const displayName = formatSpaceName(space.name)
    unarchiveSpace.mutate(space.id, {
      onSuccess: () => {
        toast.success(`Restored ${displayName}`)
        onRestored?.(space)
      },
      onError: () => toast.error(`Couldn't restore ${displayName}`),
    })
  }

  return (
    <section aria-label="Archived spaces" className="flex flex-col gap-3">
      <Action
        variant="ghost"
        onClick={() => setExpanded((previous) => !previous)}
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        className="self-start py-2 text-sm"
      >
        <FontAwesomeIcon icon={expanded ? faChevronUp : faChevronDown} className="w-3 h-3" aria-hidden="true" />
        {pluralize(archivedSpaces.length, 'archived space')}
      </Action>

      {expanded && (
        <Card variant="paper-warm">
          <ul id={listId} className="divide-y divide-paper-edge">
            {archivedSpaces.map((space) => {
              const displayName = formatSpaceName(space.name)
              const restoring = unarchiveSpace.isPending && unarchiveSpace.variables === space.id
              return (
                <li key={space.id} className="flex items-center gap-3 px-4 py-3">
                  <span aria-hidden="true" className="text-xl">
                    {getSpaceEmoji(space.icon) ?? '✨'}
                  </span>
                  <span className="flex-1 min-w-0 truncate text-sm font-bold text-ink">{displayName}</span>
                  <Action
                    variant="ghost"
                    onClick={() => restore(space)}
                    disabled={restoring}
                    aria-label={`Restore ${displayName}`}
                    className="-mr-2 px-2 py-2 text-sm"
                  >
                    Restore
                  </Action>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </section>
  )
}
