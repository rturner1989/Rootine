import { motion } from 'motion/react'
import { type ReactNode, useEffect, useRef } from 'react'
import { DETAILS_SHARE } from '../../utils/house/view'
import { TRANSITION } from '../../utils/motion'
import Action from '../ui/Action'

export type DetailsColumnProps = {
  label: string
  onClose: () => void
  children: ReactNode
}

// What stands in front of the house: the back chip, top left, and on the right
// the details of a plant brought forward or a list of plants. Escape goes back
// too, unless something above it (a menu, a dialog) has it first. Focus goes to
// the back chip as it opens.
export default function DetailsColumn({ label, onClose, children }: DetailsColumnProps) {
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
    <motion.div data-details-column="" className="absolute inset-0 z-30 pointer-events-none" onKeyDown={closeOnEscape}>
      <motion.div
        className="absolute top-0 left-0 pointer-events-auto"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: TRANSITION.standardExit }}
        transition={TRANSITION.standard}
      >
        <Action ref={backRef} variant="flat" onClick={onClose}>
          <span aria-hidden="true">←</span> Back to the house
        </Action>
      </motion.div>
      <motion.section
        ref={sectionRef}
        aria-label={label}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex items-center pointer-events-auto py-2 pr-2 outline-none"
        style={{ width: `${DETAILS_SHARE * 100}%` }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: TRANSITION.standardExit }}
        transition={TRANSITION.large}
      >
        {children}
      </motion.section>
    </motion.div>
  )
}
