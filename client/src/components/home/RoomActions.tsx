import { AnimatePresence, motion } from 'motion/react'
import type { Space } from '../../types/space'
import { FADE } from '../../utils/motion'
import { formatSpaceName } from '../../utils/spaceIcons'
import SpaceMenu from '../spaces/SpaceMenu'
import AddPlantButton from './AddPlantButton'

// hasAdd: false where the room's empty state has the button instead.
export type RoomActionsProps = {
  space: Space
  hasAdd?: boolean
}

// What stands beside a room's heading, in the Simple view and in the opened room.
export default function RoomActions({ space, hasAdd = true }: RoomActionsProps) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <AnimatePresence initial={false}>
        {hasAdd && (
          <motion.div key="add" {...FADE}>
            <AddPlantButton space={space} variant="quiet" />
          </motion.div>
        )}
      </AnimatePresence>
      <SpaceMenu space={space} label={`${formatSpaceName(space.name)} actions`} />
    </div>
  )
}
