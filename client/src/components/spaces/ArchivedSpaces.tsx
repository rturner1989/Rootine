import { AnimatePresence, motion } from 'motion/react'
import { useSpaces } from '../../hooks/useSpaces'
import { COLLAPSE } from '../../utils/motion'
import Action from '../ui/Action'

export type ArchivedSpacesProps = { onOpen: () => void }

// The way to the archived spaces, there only while there are any. The dialog it
// opens is the page's to place: closing it can outlast this button.
export default function ArchivedSpaces({ onOpen }: ArchivedSpacesProps) {
  const { data: archivedSpaces = [] } = useSpaces({ scope: 'archived' })

  return (
    <AnimatePresence initial={false}>
      {archivedSpaces.length > 0 && (
        <motion.div key="archived" {...COLLAPSE}>
          <Action variant="flat" onClick={onOpen} aria-haspopup="dialog">
            Archived spaces · {archivedSpaces.length}
          </Action>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
