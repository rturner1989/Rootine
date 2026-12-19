import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { TRANSITION } from '../../utils/motion'

// The animated step swap shared by the modal wizards (WizardDialog → AddSpace,
// and AddPlantDialog). Crossfades `children` on `currentKey` change and
// animates the container height to the new content's measured height:
//   - synchronous callback-ref measure on mount (so a taller step never
//     flashes clipped then grows),
//   - a ResizeObserver for in-step changes (e.g. a validation error appearing),
//   - a per-key height cache so a return visit (Back) resizes during the
//     outgoing fade rather than growing under the incoming content.
// Height, not framer `layout` (which scales/squishes the fading content).
// Reduced motion keeps the fade and snaps the height (MotionConfig in App.tsx).
// Onboarding has its own (fixed-height) transition.
//
// `animateHeight={false}` → crossfade only, no height animation: for steps
// that own their own height/scroll (e.g. a search-results list that must stay
// bounded + scroll, like AddPlant's species step). Each step fills the dialog
// (flex-1), so the swap is a clean fade with no resize.
export type WizardTransitionProps = {
  currentKey: string | number
  children?: ReactNode
  animateHeight?: boolean
}

export default function WizardTransition({ currentKey, children, animateHeight = true }: WizardTransitionProps) {
  const observerRef = useRef<ResizeObserver | null>(null)
  const heightsRef = useRef<Record<string | number, number>>({})
  const [height, setHeight] = useState<number | null>(null)

  // Start animating toward the new key's cached height right away (during the
  // outgoing fade); the callback ref confirms the exact height on mount.
  useEffect(() => {
    if (!animateHeight) return
    const cached = heightsRef.current[currentKey]
    if (cached != null) setHeight(cached)
  }, [currentKey, animateHeight])

  function measure(node: HTMLDivElement | null) {
    observerRef.current?.disconnect()
    observerRef.current = null
    if (!node) return
    const apply = (value: number) => {
      heightsRef.current[currentKey] = value
      setHeight(value)
    }
    apply(node.offsetHeight)
    if (typeof ResizeObserver !== 'undefined') {
      observerRef.current = new ResizeObserver(([entry]) => apply(entry.contentRect.height))
      observerRef.current.observe(node)
    }
  }

  if (!animateHeight) {
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: TRANSITION.standardExit }}
          transition={TRANSITION.standard}
          className="flex-1 flex flex-col min-h-0"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    )
  }

  return (
    <motion.div animate={{ height: height ?? 'auto' }} transition={TRANSITION.standard} className="overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentKey}
          ref={measure}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: TRANSITION.standardExit }}
          transition={TRANSITION.standard}
          className="flex flex-col gap-4"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  )
}
