import { motion, useReducedMotionConfig } from 'motion/react'
import { type ReactNode, type Ref, useRef } from 'react'
import { DETAILS_WIDTH_CSS, PLANT_SLOT_CSS } from '../../utils/house/view'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import BackChip from './BackChip'

export type DetailsColumnProps = {
  ref?: Ref<HTMLDivElement>
  label: string
  onClose: () => void
  children: ReactNode
}

// The details arrive from the right as a page going forward does, and leave the
// same way. Under reduced motion they only fade.
const SLIDE_IN = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 24, transition: TRANSITION.standardExit },
  transition: TRANSITION.pageEnter,
}

// What stands in front of the house beside a plant brought forward: the back chip,
// top left, and on the right its details.
export default function DetailsColumn({ ref, label, onClose, children }: DetailsColumnProps) {
  const isReducedMotion = useReducedMotionConfig() ?? false
  const sectionRef = useRef<HTMLElement>(null)

  return (
    <motion.div ref={ref} className="absolute inset-0 z-30 pointer-events-none">
      <BackChip detailsRef={sectionRef} onClick={onClose} />
      <motion.section
        ref={sectionRef}
        aria-label={label}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex items-center pointer-events-none py-2 pr-2 outline-none"
        style={{ width: DETAILS_WIDTH_CSS, paddingLeft: PLANT_SLOT_CSS }}
        {...(isReducedMotion ? fadeOnly(SLIDE_IN) : SLIDE_IN)}
      >
        {/* Room on the left for the care buttons' hover shadow, kept inside the
            gap before the words so it covers none of the plant. */}
        <div className="pointer-events-auto -ml-6 max-h-full w-[calc(100%+1.5rem)] max-w-[424px] overflow-y-auto pl-6">
          {children}
        </div>
      </motion.section>
    </motion.div>
  )
}
