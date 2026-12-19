import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { DURATION, TRANSITION } from '../../utils/motion'
import Action from './Action'
import Card from './Card'
import Heading, { type HeadingVariant } from './Heading'
import Skeleton from './Skeleton'

const MotionCard = motion.create(Card)

// Two-phase view-all choreography:
// 1. View-all button swooshes out (left-slide + fade)
// 2. Once exit-complete fires, parent triggers the real expand
//    (re-render with expanded=true)
// 3. On collapse, view-all is gated by a 600ms re-entry timer so the
//    card move + sibling cards re-enter visibly before the affordance
//    pops back in.
//
// Consumer-owned: per-item stagger inside `children`. The card's
// layout transition runs for ~400ms (a standard delay + a standard duration);
// stagger your item reveals with `delay: 0.4 + ...` if you want them
// to land after the card finishes moving.

const SECTION_TRANSITION = {
  ...TRANSITION.standard,
  layout: { ...TRANSITION.standard, delay: DURATION.standard },
}

const VIEW_ALL_ENTER = { opacity: 1, height: 'auto', x: 0, transition: TRANSITION.standard }
const VIEW_ALL_EXIT = { opacity: 0, x: -120, transition: TRANSITION.standardExit }
const VIEW_ALL_FADE = { opacity: 0, transition: TRANSITION.standardExit }

type ViewAll = { count: number; onClick: () => void }

// Prop notes:
//   initial   typed from MotionCard's own `initial` rather than restated, so
//             it stays correct if Motion's accepted shapes change
//   loading   the header is known before the data is, so it renders for
//             real and only the body shimmers
//   skeleton  swaps the default shimmer lines for a shape matching the body
export type DialogCardProps = {
  icon?: ReactNode
  label: ReactNode
  headingVariant?: HeadingVariant
  badge?: ReactNode
  viewAll?: ViewAll | null
  expanded?: boolean
  initial?: ComponentProps<typeof MotionCard>['initial']
  bodyClassName?: string
  className?: string
  loading?: boolean
  loadingLabel?: string
  skeleton?: ReactNode
  children?: ReactNode
}

const DEFAULT_SKELETON = <Skeleton.Text lines={3} className="px-2 pb-1" />

// `initial` defaults to false so a card mounting with its page (Today's
// widgets, the organiser) simply appears. Consumers that mount and
// unmount a card *during* a session — the drawer's group list, where a
// sibling leaves on expand and comes back on collapse — pass an enter
// state so the return matches the exit instead of popping.
export default function DialogCard({
  icon,
  label,
  headingVariant = 'card',
  badge,
  viewAll,
  expanded = false,
  initial = false,
  bodyClassName = '',
  className = '',
  loading = false,
  loadingLabel = 'Loading…',
  skeleton = DEFAULT_SKELETON,
  children,
}: DialogCardProps) {
  const showViewAllSlot = Boolean(viewAll) && !expanded
  const reduceMotion = useReducedMotionConfig()

  const [viewAllLeaving, setViewAllLeaving] = useState(false)
  const [viewAllReady, setViewAllReady] = useState(showViewAllSlot)
  const showViewAll = viewAllReady && !viewAllLeaving

  useEffect(() => {
    if (showViewAllSlot) {
      setViewAllLeaving(false)
      const handle = setTimeout(() => setViewAllReady(true), 600)
      return () => clearTimeout(handle)
    }
    setViewAllReady(false)
  }, [showViewAllSlot])

  function handleViewAllClick() {
    setViewAllLeaving(true)
  }

  function handleViewAllExitComplete() {
    if (viewAllLeaving) {
      viewAll?.onClick()
      setViewAllLeaving(false)
    }
  }

  return (
    <MotionCard
      layout
      variant="paper-warm"
      initial={initial}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={SECTION_TRANSITION}
      className={`${expanded ? 'flex-1 min-h-0 overflow-hidden' : ''} ${className}`}
    >
      <Card.Header divider={false} className="flex items-center justify-between px-4 pt-3.5 pb-2 shrink-0">
        {/* layout="position" counter-scales the header against the card's
            grow transform. Framer animates layout by scaling, so any
            child without its own layout prop gets squashed for the
            duration — the rows correct themselves the same way. */}
        <motion.div layout="position" className="flex items-center gap-2 min-w-0">
          <Heading as="h3" variant={headingVariant} className="text-ink flex items-center gap-2">
            {icon}
            {label}
          </Heading>
        </motion.div>
        {badge && (
          <motion.div layout="position" className="shrink-0">
            {badge}
          </motion.div>
        )}
      </Card.Header>
      <Card.Body className={`px-2 pb-2 ${expanded ? '' : '!overflow-visible'} ${bodyClassName}`}>
        {loading ? <Skeleton.Region label={loadingLabel}>{skeleton}</Skeleton.Region> : children}
      </Card.Body>
      <Card.Footer divider={false}>
        <AnimatePresence initial={false} onExitComplete={handleViewAllExitComplete}>
          {/* `viewAll &&` narrows for `.count` below — the project forbids
              non-null assertions. showViewAllSlot gates viewAllReady on
              `viewAll` being truthy, so in practice this is never false
              while showViewAll is true; the one behavioural difference
              from the untyped original is a parent that flips `viewAll`
              to null the same render `expanded` goes false skips this
              frame instead of throwing on `viewAll.count`. */}
          {showViewAll && viewAll && (
            <motion.div
              key="view-all"
              initial={{ opacity: 0, height: 0 }}
              animate={VIEW_ALL_ENTER}
              exit={reduceMotion ? VIEW_ALL_FADE : VIEW_ALL_EXIT}
              className="overflow-hidden px-4 pb-3 pt-1"
            >
              <Action
                variant="unstyled"
                onClick={handleViewAllClick}
                disabled={expanded || viewAllLeaving}
                aria-expanded={expanded}
                className="text-emerald text-xs font-bold underline decoration-dotted"
              >
                View all ({viewAll.count})
              </Action>
            </motion.div>
          )}
        </AnimatePresence>
      </Card.Footer>
    </MotionCard>
  )
}
