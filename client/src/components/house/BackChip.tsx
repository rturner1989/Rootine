import { motion } from 'motion/react'
import { type RefObject, useEffect, useEffectEvent, useRef } from 'react'
import { isDialogOpen } from '../../utils/focus'
import { FADE } from '../../utils/motion'
import Action from '../ui/Action'

// detailsRef: what stands beside it. takesFocus: false when the page loaded with a
// level open, and focus stays on the page.
export type BackChipProps = {
  detailsRef: RefObject<HTMLElement | null>
  takesFocus?: boolean
  onClick: () => void
}

// The way up a level, top left, over the drawing. Focus comes here as a level opens.
export default function BackChip({ detailsRef, takesFocus = true, onClick }: BackChipProps) {
  const chipRef = useRef<HTMLButtonElement>(null)

  // The details may have placed focus already (a list back on its row), and a
  // dialog opened on the way keeps its own.
  const takeFocus = useEffectEvent(() => {
    if (!takesFocus || isDialogOpen() || detailsRef.current?.contains(document.activeElement)) return

    chipRef.current?.focus({ preventScroll: true })
  })
  useEffect(() => takeFocus(), [])

  return (
    <motion.div {...FADE} className="absolute top-0 left-0 pointer-events-auto">
      <Action ref={chipRef} size="sm" onClick={onClick}>
        <span aria-hidden="true">←</span> Back to the house
      </Action>
    </motion.div>
  )
}
