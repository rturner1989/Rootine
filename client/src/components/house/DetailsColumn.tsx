import { motion, useReducedMotionConfig } from 'motion/react'
import { type ReactNode, type Ref, useEffect, useEffectEvent, useRef } from 'react'
import { isDialogOpen } from '../../utils/focus'
import { LEFT_BLOCK_CSS } from '../../utils/house/layout'
import { DETAILS_WIDTH_CSS, PLANT_SLOT_CSS } from '../../utils/house/view'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import Action from '../ui/Action'

// takesFocus: false when the page loaded with this open, and focus stays on the page.
export type DetailsColumnProps = {
  ref?: Ref<HTMLDivElement>
  variant?: 'plant' | 'room'
  takesFocus?: boolean
  label: string
  onClose: () => void
  children: ReactNode
}

// A plant's details arrive from the right as a page going forward does, and leave
// the same way; a room's rise a little, as the prototype's do. Under reduced
// motion both only fade.
const SLIDE_IN = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 24, transition: TRANSITION.standardExit },
  transition: TRANSITION.pageEnter,
}

const RISE_IN = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: TRANSITION.standardExit },
  transition: TRANSITION.large,
}

// What stands in front of the house: the back chip, top left, and on the right
// the details of the plant brought forward or of the open room. Focus goes to
// the back chip as it opens. (Escape goes back too: useLevelEscape.)
export default function DetailsColumn({
  ref,
  variant = 'plant',
  takesFocus = true,
  label,
  onClose,
  children,
}: DetailsColumnProps) {
  const isReducedMotion = useReducedMotionConfig() ?? false
  const backRef = useRef<HTMLButtonElement>(null)
  const sectionRef = useRef<HTMLElement>(null)

  // What it holds may have placed focus already (a list back on its row), and a
  // dialog opened on the way keeps its own.
  const takeFocus = useEffectEvent(() => {
    if (!takesFocus || isDialogOpen() || sectionRef.current?.contains(document.activeElement)) return

    backRef.current?.focus({ preventScroll: true })
  })
  useEffect(() => takeFocus(), [])

  function renderSection() {
    if (variant === 'room')
      return (
        <motion.section
          ref={sectionRef}
          aria-label={label}
          tabIndex={-1}
          className="absolute inset-y-0 right-0 pointer-events-auto outline-none"
          style={{ left: LEFT_BLOCK_CSS }}
          {...(isReducedMotion ? fadeOnly(RISE_IN) : RISE_IN)}
        >
          {children}
        </motion.section>
      )

    return (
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
    )
  }

  return (
    <motion.div ref={ref} className="absolute inset-0 z-30 pointer-events-none">
      <motion.div
        className="absolute top-0 left-0 pointer-events-auto"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: TRANSITION.standardExit }}
        transition={TRANSITION.standard}
      >
        <Action ref={backRef} size="sm" onClick={onClose}>
          <span aria-hidden="true">←</span> Back to the house
        </Action>
      </motion.div>
      {renderSection()}
    </motion.div>
  )
}
