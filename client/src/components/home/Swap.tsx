import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { FADE } from '../../utils/motion'

// One thing taking another's place in the same spot: both stand there while they
// cross, so nothing below them jumps. A name of null is nothing at all.
export default function Swap({ name, children }: { name: string | null; children: ReactNode }) {
  return (
    <div className="grid grid-rows-[minmax(0,1fr)] [&>*]:col-start-1 [&>*]:row-start-1 h-full">
      <AnimatePresence initial={false}>
        {name && (
          <motion.div key={name} {...FADE} className="flex flex-col min-w-0 min-h-0">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
