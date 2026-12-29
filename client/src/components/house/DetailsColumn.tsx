import { motion, useReducedMotionConfig } from 'motion/react'
import { type ReactNode, type Ref, useEffect, useRef } from 'react'
import { DETAILS_WIDTH_CSS, PLANT_SLOT_CSS } from '../../utils/house/view'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import Action from '../ui/Action'

export type DetailsColumnProps = {
  ref?: Ref<HTMLDivElement>
  label: string
  onClose: () => void
  children: ReactNode
}

// The details arrive from the right as a page going forward does, and leave the
// same way; under reduced motion they only fade.
const SLIDE_IN = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 24, transition: TRANSITION.standardExit },
  transition: TRANSITION.pageEnter,
}

// What stands in front of the house: the back chip, top left, and on the right
// the details of the plant brought forward. Escape goes back
// too, unless something above it (a menu, a dialog) has it first. Focus goes to
// the back chip as it opens.

export default function DetailsColumn({ ref, label, onClose, children }: DetailsColumnProps) {
  const isReducedMotion = useReducedMotionConfig() ?? false
  const backRef = useRef<HTMLButtonElement>(null)
  const sectionRef = useRef<HTMLElement>(null)

  // What it holds may have placed focus already (a list back on its row).
  useEffect(() => {
    if (sectionRef.current?.contains(document.activeElement)) return

    backRef.current?.focus({ preventScroll: true })
  }, [])

  function closeOnEscape(event: React.KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return

    event.preventDefault()
    onClose()
  }

  return (
    <motion.div ref={ref} className="absolute inset-0 z-30 pointer-events-none" onKeyDown={closeOnEscape}>
      <motion.div
        className="absolute top-0 left-0 pointer-events-auto"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: TRANSITION.standardExit }}
        transition={TRANSITION.standard}
      >
        <Action ref={backRef} variant="flat-sm" onClick={onClose}>
          <span aria-hidden="true">←</span> Back to the house
        </Action>
      </motion.div>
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
