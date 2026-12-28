import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { useEffect, useRef } from 'react'
import useFocusTrap from '../hooks/useFocusTrap'
import { useUnseenAchievements } from '../hooks/useUnseenAchievements'
import { CELEBRATE_SPRING, TRANSITION } from '../utils/motion'
import Action from './ui/Action'
import Heading from './ui/Heading'

// Placeholder splash for splash-surface achievements (login_streak_*).
// Renders the front of the unseen queue as a full-screen overlay; the
// "Continue" action marks it seen and the next entry (if any) takes
// its place. Visual is intentionally minimal — placeholder pending a
// proper trophy-room design pass.
const CARD_MOTION = {
  initial: { scale: 0.85, y: 12 },
  animate: { scale: 1, y: 0 },
  exit: { scale: 0.95, y: 8 },
  transition: CELEBRATE_SPRING,
}

export default function AchievementSplash() {
  // Under reduced motion the card stays put and rides the backdrop's fade.
  const cardMotion = useReducedMotionConfig() ? null : CARD_MOTION
  const { achievements, markSeen } = useUnseenAchievements()
  const next = achievements[0]
  const dialogRef = useRef<HTMLDivElement>(null)
  const continueRef = useRef<HTMLButtonElement>(null)

  useFocusTrap(dialogRef, Boolean(next))

  // The leaving splash detaches after the next one has attached (it stays for
  // its exit animation), so its null must not clear the trap's container.
  function keepDialog(node: HTMLDivElement | null) {
    if (node) dialogRef.current = node
  }

  // Keyed on the id, so a refetch that returns the same splash as a new object
  // doesn't send focus to the page and back.
  const nextId = next?.id
  useEffect(() => {
    if (nextId === undefined) return

    continueRef.current?.focus()
    return () => document.getElementById('main-content')?.focus()
  }, [nextId])

  return (
    <AnimatePresence>
      {next ? (
        <motion.div
          key={next.id}
          ref={keepDialog}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: TRANSITION.largeExit }}
          transition={TRANSITION.large}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/60 backdrop-blur-sm p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`achievement-splash-title-${next.id}`}
        >
          <motion.div
            {...cardMotion}
            className="bg-paper border border-paper-edge/50 rounded-md shadow-xl max-w-sm w-full p-8 flex flex-col items-center gap-4 text-center"
          >
            <div aria-hidden="true" className="text-7xl">
              {next.emoji}
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-sunshine-deep">Achievement unlocked</p>
            <Heading as="h2" id={`achievement-splash-title-${next.id}`} variant="panel" className="text-ink">
              {next.label}
            </Heading>
            <Action ref={continueRef} variant="unstyled" onClick={() => markSeen(next.id)} className="mt-2 w-full">
              Continue
            </Action>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
