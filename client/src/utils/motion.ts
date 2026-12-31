import type { Transition } from 'motion/react'

// The motion vocabulary for Motion, in seconds. globals.css holds the same
// durations and easings in ms for CSS (`--transition-duration-*`, `--ease-*`),
// and tests/utils/motion.test.ts fails if the two drift. Which job takes which
// token: CLAUDE.md "Motion".
export const DURATION = {
  quick: 0.15,
  standard: 0.2,
  large: 0.3,
  expressive: 0.5,
} as const

export const EASE = {
  enter: [0.33, 1, 0.68, 1],
  exit: [0.32, 0, 0.67, 0],
} as const

// The shortest exit Motion honours. In the browser it treats a zero duration
// as unset and falls back to its default, so a leaving page lingered ~150ms.
export const INSTANT_EXIT = 0.01

// No animation at all: Motion sets the value without measuring where it was.
export const INSTANT = { type: false } as const

// Each exit runs one duration shorter than its entry, so a closing surface
// gets out of the way faster than it arrived.
//
// The page slide keeps Motion's 'easeOut' rather than EASE.enter: it is the
// curve the page transition was tuned on over three rounds (app-shell doc
// §5.3), and moving it would change how every navigation feels.
export const TRANSITION = {
  quick: { duration: DURATION.quick, ease: EASE.enter },
  quickExit: { duration: DURATION.quick, ease: EASE.exit },
  standard: { duration: DURATION.standard, ease: EASE.enter },
  standardExit: { duration: DURATION.quick, ease: EASE.exit },
  large: { duration: DURATION.large, ease: EASE.enter },
  largeExit: { duration: DURATION.standard, ease: EASE.exit },
  expressive: { duration: DURATION.expressive, ease: EASE.enter },
  pageEnter: { duration: DURATION.standard, ease: 'easeOut' },
  pageExit: { duration: INSTANT_EXIT },
} as const

// The welcome ↔ wizard card morph. Both ends of the shared layoutId carry it,
// because Motion reads the target element's transition. Content on either
// side waits MORPH_SETTLED before fading in.
export const MORPH = { ...TRANSITION.expressive, delay: 0.3 } as const
export const MORPH_SETTLED = MORPH.delay + MORPH.duration
// The leaving side stays mounted a beat past MORPH_SETTLED, so the shared card
// keeps its source rect for the whole morph.
export const MORPH_HOLD = MORPH_SETTLED + 0.05

// The achievement splash card springs in: a celebration, deliberately
// livelier than any open/close.
export const CELEBRATE_SPRING = { type: 'spring', stiffness: 320, damping: 26 } as const

// A swap in place.
export const FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: TRANSITION.standardExit },
  transition: TRANSITION.standard,
} as const

// A block added to or taken out of the page's flow. It clips only while its
// height moves, so shadows and focus rings inside it show once it is open.
export const COLLAPSE = {
  initial: { opacity: 0, height: 0, overflow: 'hidden' },
  animate: { opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } },
  exit: { opacity: 0, height: 0, overflow: 'hidden', transition: TRANSITION.standardExit },
  transition: TRANSITION.standard,
} as const

// MotionConfig snaps transforms under reduced motion rather than dropping
// them, so a surface that moves on exit would jump to its end position and
// then fade. Such a surface swaps to this under useReducedMotionConfig: the
// same timing, opacity only.
type SurfaceMotion = { exit: { transition?: Transition }; transition: Transition }

export function fadeOnly({ exit, transition }: SurfaceMotion) {
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0, transition: exit.transition },
    transition,
  }
}
