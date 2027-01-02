import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useAddPlant } from '../../hooks/useAddPlant'
import type { Space } from '../../types/space'
import { formatSpaceName } from '../../utils/spaceIcons'
import Action from '../ui/Action'

export type AddPlantButtonProps = {
  space: Space
  variant: 'quiet' | 'primary'
}

export default function AddPlantButton({ space, variant }: AddPlantButtonProps) {
  const { open: openAddPlant } = useAddPlant()

  return (
    <Action
      variant={variant}
      onClick={() => openAddPlant({ defaultSpaceId: space.id })}
      aria-label={`Add a plant to ${formatSpaceName(space.name)}`}
    >
      <FontAwesomeIcon icon={faPlus} className="w-3 h-3" aria-hidden="true" />
      Add a plant
    </Action>
  )
}
