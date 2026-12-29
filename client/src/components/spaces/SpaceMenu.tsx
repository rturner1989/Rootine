import { faBoxArchive, faPenToSquare, faTrash } from '@fortawesome/free-solid-svg-icons'
import { useSpaceActions } from '../../hooks/useSpaceActions'
import type { Space } from '../../types/space'
import type { ActionIconScheme, ActionIconSize } from '../ui/ActionIcon'
import Menu from '../ui/Menu'

export type SpaceMenuProps = {
  space: Space
  label: string
  scheme?: ActionIconScheme
  size?: ActionIconSize
  triggerClassName?: string
  onOpenChange?: (isOpen: boolean) => void
}

// A space's ⋮: the same three actions wherever a room is shown, the Simple
// view's room heading and the house's room label.
export default function SpaceMenu({ space, label, scheme, size, triggerClassName, onOpenChange }: SpaceMenuProps) {
  const { editSpace, archiveSpace, deleteSpace } = useSpaceActions()

  return (
    <Menu label={label} onOpenChange={onOpenChange}>
      <Menu.Trigger scheme={scheme} size={size} className={triggerClassName} />
      <Menu.Items>
        <Menu.Item icon={faPenToSquare} onClick={() => editSpace(space)}>
          Edit space
        </Menu.Item>
        <Menu.Item icon={faBoxArchive} onClick={() => archiveSpace(space)}>
          Archive space
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item icon={faTrash} variant="danger" onClick={() => deleteSpace(space)}>
          Delete space
        </Menu.Item>
      </Menu.Items>
    </Menu>
  )
}
