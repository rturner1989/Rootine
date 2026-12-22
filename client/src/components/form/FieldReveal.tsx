import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { fadeOnly, TRANSITION } from '../../utils/motion'

const FIELD_MOTION = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

export type FieldRevealProps = {
  show: boolean
  className?: string
  children: ReactNode
}

// A form field that depends on another one: it fades in when it applies and
// out when it stops applying. A field already there on open doesn't animate.
export default function FieldReveal({ show, className, children }: FieldRevealProps) {
  const fieldMotion = useReducedMotionConfig() ? fadeOnly(FIELD_MOTION) : FIELD_MOTION

  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div {...fieldMotion} className={className}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
