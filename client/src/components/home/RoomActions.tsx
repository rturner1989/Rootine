import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useAddPlant } from '../../hooks/useAddPlant'
import type { Space } from '../../types/space'
import { formatSpaceName } from '../../utils/spaceIcons'
import SpaceMenu from '../spaces/SpaceMenu'
import Action from '../ui/Action'

// What stands beside a room's heading, in the Simple view and in the opened room.
export default function RoomActions({ space }: { space: Space }) {
  const { open: openAddPlant } = useAddPlant()
  const displayName = formatSpaceName(space.name)

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Action
        variant="quiet"
        onClick={() => openAddPlant({ defaultSpaceId: space.id })}
        aria-label={`Add a plant to ${displayName}`}
      >
        <FontAwesomeIcon icon={faPlus} className="w-3 h-3" aria-hidden="true" />
        Add a plant
      </Action>
      <SpaceMenu space={space} label={`${displayName} actions`} />
    </div>
  )
}
