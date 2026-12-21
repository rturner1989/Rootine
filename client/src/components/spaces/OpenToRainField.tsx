import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { useId } from 'react'
import type { SpaceCategory } from '../../types/space'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import Toggle from '../ui/Toggle'

const ROW_MOTION = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

type OpenToRainFieldProps = {
  category: SpaceCategory
  checked: boolean
  onChange: (next: boolean) => void
}

export default function OpenToRainField({ category, checked, onChange }: OpenToRainFieldProps) {
  const captionId = useId()
  const rowMotion = useReducedMotionConfig() ? fadeOnly(ROW_MOTION) : ROW_MOTION

  return (
    <AnimatePresence initial={false}>
      {category === 'outdoor' && (
        <motion.div {...rowMotion} className="flex items-center gap-3">
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-bold text-ink">Open to rain</span>
            <span id={captionId} className="block text-xs text-ink-soft leading-snug mt-0.5">
              Rain waters the plants here. Turn off for a greenhouse or a covered spot.
            </span>
          </span>
          <Toggle
            checked={checked}
            onChange={onChange}
            label="Open to rain"
            aria-describedby={captionId}
            className="mr-1"
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
