import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { usePhotoPicker } from '../../hooks/usePhotoPicker'
import { useQuickCare } from '../../hooks/useQuickCare'
import type { Plant } from '../../types/plant'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import RadialWheel, { type RadialWheelSize, type RadialWheelSpoke } from '../ui/RadialWheel'

// Six-spoke layout matches the RadialWheel SIX_SPOKE_SWEEPS preset
// (12/6 + 2/4/8/10). The two `disabled` slots are placeholders for
// upcoming actions — surface their intent visually so users see what's
// coming, rather than hiding behind a 4-spoke layout that'd need
// rebalancing when we add them. Exported for any plant-action surface
// that wants the same six spokes (PlantQuickDialog, etc.).
export const PLANT_ACTION_SPOKES: RadialWheelSpoke[] = [
  { id: 'water', icon: '💧', label: 'Water' },
  { id: 'feed', icon: '🌱', label: 'Feed' },
  { id: 'photo', icon: '📷', label: 'Photo' },
  { id: 'doctor', icon: '🩺', label: 'Doctor' },
  { id: 'note', icon: '📝', label: 'Note', disabled: true, disabledReason: 'Coming soon' },
  { id: 'move', icon: '🪴', label: 'Move', disabled: true, disabledReason: 'Coming soon' },
]

type Position = { x: number; y: number }

export type ActionWheelProps = {
  plant?: Plant | null
  open: boolean
  onOpenChange?: (open: boolean) => void
  anchor?: HTMLElement | null
  centered?: boolean
  size?: RadialWheelSize
  primaryAction?: string | null
  centreSlot?: ReactNode
}

// Plant-scoped wheel rendered as a fixed-position portal overlay so
// the trigger element's layout stays untouched. `anchor` is a DOM
// node (typically the element that opened the wheel); the wheel
// centres on the anchor's bounding rect. Page scroll closes the wheel
// rather than tracking — anchored elements moving under it would feel
// unstable.
const WHEEL_MOTION = {
  initial: { opacity: 0, scale: 0.85 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.85, transition: TRANSITION.standardExit },
  transition: TRANSITION.standard,
}

export default function ActionWheel({
  plant,
  open,
  onOpenChange,
  anchor,
  centered = false,
  size = 'md',
  primaryAction,
  centreSlot,
}: ActionWheelProps) {
  const navigate = useNavigate()
  const wheelMotion = useReducedMotionConfig() ? fadeOnly(WHEEL_MOTION) : WHEEL_MOTION
  const logQuickCare = useQuickCare(plant)
  const { openPicker } = usePhotoPicker(plant?.id)
  const [position, setPosition] = useState<Position | null>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  // Persists across portal mount cycles — RadialWheel re-mounts every
  // time the wheel opens, so its internal first-open detection resets
  // and the orbit choreography would replay forever. Marked when the
  // first open closes: marking it on open landed before the portal
  // mounted, so the wheel never orbited at all.
  const [firstOpenSeen, setFirstOpenSeen] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setFirstOpenSeen(true)
  }

  // The wheel's own buttons unmount on close, so without this focus falls
  // to <body>. Restore only when focus is still on the wheel or already
  // lost: a spoke that opened a dialog or navigated owns focus by then.
  // Checked again once the exit animation ends, because a scrim click
  // closes on pointerdown and the mousedown that follows focuses the
  // still-mounted scrim, which then unmounts.
  const openerRef = useRef<HTMLElement | null>(null)
  const currentAnchor = useEffectEvent(() => anchor)

  function restoreFocusIfLost() {
    const opener = openerRef.current
    if (!opener) return

    const focused = document.activeElement
    const focusLost = !focused || focused === document.body || overlayRef.current?.contains(focused)
    if (focusLost && opener.isConnected) opener.focus()
  }

  const restoreOnClose = useEffectEvent(restoreFocusIfLost)

  useEffect(() => {
    if (!open) return
    const focusedOnOpen = document.activeElement
    openerRef.current =
      focusedOnOpen instanceof HTMLElement && focusedOnOpen !== document.body
        ? focusedOnOpen
        : (currentAnchor() ?? null)
    return () => restoreOnClose()
  }, [open])

  function handleExitComplete() {
    restoreFocusIfLost()
    openerRef.current = null
  }

  useEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    if (centered) {
      // Centre on the viewport — dialog-style. No anchor tracking, no
      // close-on-scroll (a centred dialog stays put). The opt-in for
      // surfaces like ritual rows, where anchoring to a row feels
      // off-balance.
      setPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      return
    }
    if (!anchor) {
      setPosition(null)
      return
    }
    const rect = anchor.getBoundingClientRect()
    setPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })

    function close() {
      onOpenChange?.(false)
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open, anchor, onOpenChange, centered])

  const spokes = PLANT_ACTION_SPOKES.map((spoke) => ({ ...spoke, primary: spoke.id === primaryAction }))

  function handleSpoke(spokeId: string) {
    onOpenChange?.(false)
    if (!plant) return

    if (spokeId === 'water') {
      logQuickCare('watering')
      return
    }
    if (spokeId === 'feed') {
      logQuickCare('feeding')
      return
    }
    if (spokeId === 'photo') {
      openPicker()
      return
    }
    if (spokeId === 'doctor') {
      navigate(`/plants/${plant.id}`)
    }
  }

  return createPortal(
    <AnimatePresence onExitComplete={handleExitComplete}>
      {open && position ? (
        <motion.div key="wheel-overlay" ref={overlayRef} className="fixed inset-0 z-[60]">
          <motion.button
            type="button"
            aria-label="Close action wheel"
            className="absolute inset-0 bg-ink/30 backdrop-blur-light cursor-default focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-forest focus-visible:ring-inset"
            onClick={() => onOpenChange?.(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: TRANSITION.standardExit }}
            transition={TRANSITION.standard}
          />
          <div
            className="absolute pointer-events-none"
            style={{ left: position.x, top: position.y, transform: 'translate(-50%, -50%)' }}
          >
            <motion.div {...wheelMotion} className="pointer-events-auto">
              <RadialWheel
                size={size}
                centreLabel={plant ? `Actions for ${plant.nickname}` : 'Actions'}
                centreSlot={centreSlot}
                spokes={spokes}
                onSpoke={handleSpoke}
                open
                onOpenChange={onOpenChange}
                firstOpenSeen={firstOpenSeen}
              />
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
