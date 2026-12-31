import { motion } from 'motion/react'
import { type ReactNode, useState } from 'react'
// biome-ignore lint/style/noRestrictedImports: useHeightObserver is app-agnostic; hooks/ owns every hook
import { useHeightObserver } from '../../hooks/useHeightObserver'
// biome-ignore lint/style/noRestrictedImports: useHeightTransition is app-agnostic; hooks/ owns every hook
import { useHeightTransition } from '../../hooks/useHeightTransition'

export type AnimatedHeightProps = {
  children?: ReactNode
  className?: string
}

// Follows its content's height smoothly as the content grows and shrinks. It
// animates the height itself: Motion's `layout` scales, which squashes text.
// Clip, not hidden: focusing a field below the edge must not scroll the box.
// For its first 300ms, in a dialog or not, it takes each height at once.
export default function AnimatedHeight({ children, className = '' }: AnimatedHeightProps) {
  const [height, setHeight] = useState<number | null>(null)
  const measure = useHeightObserver(setHeight)
  const transition = useHeightTransition()

  return (
    <motion.div
      initial={false}
      animate={{ height: height ?? 'auto' }}
      transition={transition}
      className={`overflow-clip ${className}`}
    >
      <div ref={measure}>{children}</div>
    </motion.div>
  )
}
