import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import type { AriaRole, ReactNode, RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
// biome-ignore lint/style/noRestrictedImports: useFocusTrap is app-agnostic; hooks/ owns every hook
import useFocusTrap, { FOCUSABLE_SELECTOR } from '../../hooks/useFocusTrap'
import { fadeOnly, TRANSITION } from '../../utils/motion'

// Anchored popover panel. Two positioning modes:
//
//   in-flow (default) — `position: absolute` relative to a `relative`
//     ancestor. Use for in-card surfaces with no overflow constraints.
//
//   portal — `createPortal(document.body)` + `position: fixed` keyed to
//     the anchor's getBoundingClientRect, flipped or shifted to stay in
//     the viewport. Use for dropdowns that need to escape
//     overflow/transform containers (e.g. overflow menus inside a scroll
//     area).
//
// Parent owns `open` + the anchor element (passed as `anchorRef` so the
// outside-click handler can ignore the trigger).

const OFFSET = 6
const PORTAL_Z = 50

const PANEL_MOTION = {
  initial: { opacity: 0, scale: 0.95, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: -4, transition: TRANSITION.standardExit },
  transition: TRANSITION.standard,
}

const SURFACE_CLASS = {
  panel: 'action-surface-panel',
  glass: 'glass-card rounded-md',
  'glass-dense': 'glass-card-dense rounded-md',
} as const

export type PopoverSurface = keyof typeof SURFACE_CLASS

const PLACEMENT_ORIGIN = {
  'bottom-left': 'origin-top-left',
  'bottom-right': 'origin-top-right',
  'top-left': 'origin-bottom-left',
  'top-right': 'origin-bottom-right',
} as const

export type PopoverPlacement = keyof typeof PLACEMENT_ORIGIN

const PLACEMENT_INFLOW_POSITION = {
  'bottom-left': 'absolute top-full left-0 mt-2 z-30',
  'bottom-right': 'absolute top-full right-0 mt-2 z-30',
  'top-left': 'absolute bottom-full left-0 mb-2 z-30',
  'top-right': 'absolute bottom-full right-0 mb-2 z-30',
} as const

type PortalPosition = { top?: number; left?: number; bottom?: number; right?: number }

type PanelSize = { width: number; height: number }

const VIEWPORT_MARGIN = 8

function positionFromRect(placement: PopoverPlacement, rect: DOMRect): PortalPosition {
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  switch (placement) {
    case 'bottom-left':
      return { top: rect.bottom + OFFSET, left: rect.left }
    case 'top-right':
      return { bottom: viewportHeight - rect.top + OFFSET, right: viewportWidth - rect.right }
    case 'top-left':
      return { bottom: viewportHeight - rect.top + OFFSET, left: rect.left }
    default:
      return { top: rect.bottom + OFFSET, right: viewportWidth - rect.right }
  }
}

function clampToViewport(start: number, size: number, viewport: number): number {
  return Math.max(VIEWPORT_MARGIN, Math.min(start, viewport - VIEWPORT_MARGIN - size))
}

// Once the panel's size is known, keep it on screen: flip to the other side
// of the anchor when the preferred side is too short and the other fits,
// then shift whatever still overflows back inside the viewport margin.
function fitToViewport(
  placement: PopoverPlacement,
  rect: DOMRect,
  panel: PanelSize,
): { position: PortalPosition; placement: PopoverPlacement } {
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const preferTop = placement.startsWith('top')
  const alignRight = placement.endsWith('right')

  const belowTop = rect.bottom + OFFSET
  const aboveTop = rect.top - OFFSET - panel.height
  const fitsBelow = belowTop + panel.height <= viewportHeight - VIEWPORT_MARGIN
  const fitsAbove = aboveTop >= VIEWPORT_MARGIN
  const opensUp = preferTop ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove

  const top = clampToViewport(opensUp ? aboveTop : belowTop, panel.height, viewportHeight)
  const left = clampToViewport(alignRight ? rect.right - panel.width : rect.left, panel.width, viewportWidth)

  const verticalSide = opensUp ? 'top' : 'bottom'
  const horizontalSide = alignRight ? 'right' : 'left'

  return {
    position: { top, left },
    placement: `${verticalSide}-${horizontalSide}`,
  }
}

type PopoverCloseInfo = { reason: 'outside' | 'escape' }

type PopoverCommonProps = {
  open: boolean
  onClose?: (info: PopoverCloseInfo) => void
  panelRef?: RefObject<HTMLDivElement | null>
  id?: string
  role?: AriaRole
  label?: string
  placement?: PopoverPlacement
  portal?: boolean
  surface?: PopoverSurface
  autoFocus?: boolean
  className?: string
  children?: ReactNode
}

// Modal popovers (dialog-flavoured — filter panels, day-detail) trap Tab
// and restore focus to the anchor on close, so they require the anchor
// that focus restoration targets. Non-modal popovers (menus — role="menu"
// owns its own arrow-key model) have no such dependency. Keeping this as
// a union rather than a plain `modal?: boolean` means a modal popover
// without an anchor is a type error, not a silent no-op at runtime.
type ModalPopoverProps = PopoverCommonProps & { modal: true; anchorRef: RefObject<HTMLElement | null> }
type NonModalPopoverProps = PopoverCommonProps & { modal?: false; anchorRef?: RefObject<HTMLElement | null> }

export type PopoverProps = ModalPopoverProps | NonModalPopoverProps

export default function Popover({
  open,
  onClose,
  anchorRef,
  panelRef: externalPanelRef,
  id,
  role = 'dialog',
  label,
  placement = 'bottom-left',
  portal = false,
  surface = 'panel',
  autoFocus = false,
  modal = false,
  className = '',
  children,
}: PopoverProps) {
  const internalPanelRef = useRef<HTMLDivElement>(null)
  const panelRef = externalPanelRef ?? internalPanelRef
  const panelMotion = useReducedMotionConfig() ? fadeOnly(PANEL_MOTION) : PANEL_MOTION
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null)
  const [panelSize, setPanelSize] = useState<PanelSize | null>(null)

  useEffect(() => {
    if (!open) return
    function handleClickOutside(event: MouseEvent) {
      if (!(event.target instanceof Node)) return
      if (panelRef.current?.contains(event.target)) return
      if (anchorRef?.current?.contains(event.target)) return
      onClose?.({ reason: 'outside' })
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose?.({ reason: 'escape' })
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open, onClose, anchorRef, panelRef])

  // WAI-ARIA APG dialog pattern — move focus into the panel on open so
  // keyboard users land inside. RAF defer so the portal-positioned panel
  // (one re-render after layout-effect) is mounted before we query.
  useEffect(() => {
    if (!open || !autoFocus) return
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (!panel) return
      const target = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      target?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [open, autoFocus, panelRef])

  // Modal dialogs trap Tab so focus can't leak to the background. Menus
  // opt out — role="menu" owns its own arrow-key model and Tab is meant
  // to exit a menu.
  useFocusTrap(panelRef, open && modal)

  // Return focus to the trigger on close so keyboard users don't get
  // dumped at the top of the document. Cleanup fires on the open→false
  // transition; capturing the anchor at effect-run keeps it stable.
  useEffect(() => {
    if (!open || !modal) return
    const trigger = anchorRef?.current
    return () => trigger?.focus?.()
  }, [open, modal, anchorRef])

  // Portal mode anchors to the trigger's bounding rect. useLayoutEffect
  // to avoid a one-frame flash at (0,0). Capture-phase scroll listener
  // so nested scroll containers also re-anchor.
  useLayoutEffect(() => {
    if (!portal || !open) {
      setAnchorRect(null)
      setPanelSize(null)
      return
    }
    const anchor = anchorRef?.current
    if (!anchor) return
    const update = () => setAnchorRect(anchor.getBoundingClientRect())
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [portal, open, anchorRef])

  // Measured before paint, then again whenever the content resizes (a day's
  // entries arrive after the panel opens). offsetWidth/Height ignore the
  // entry animation's scale transform.
  const panelMounted = portal && open && anchorRect != null
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panelMounted || !panel) return
    const measure = () => {
      const width = panel.offsetWidth
      const height = panel.offsetHeight
      setPanelSize((current) => (current?.width === width && current.height === height ? current : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [panelMounted, panelRef])

  function resolvePortalPlacement(): { position: PortalPosition; placement: PopoverPlacement } | null {
    if (!anchorRect) return null
    if (!panelSize) return { position: positionFromRect(placement, anchorRect), placement }
    return fitToViewport(placement, anchorRect, panelSize)
  }

  const portalPlacement = portal ? resolvePortalPlacement() : null
  const portalPosition = portalPlacement?.position ?? null
  const effectivePlacement = portalPlacement?.placement ?? placement

  const originClass = PLACEMENT_ORIGIN[effectivePlacement] ?? PLACEMENT_ORIGIN['bottom-left']
  const inflowPositionClass = PLACEMENT_INFLOW_POSITION[placement] ?? PLACEMENT_INFLOW_POSITION['bottom-left']
  const surfaceClass = SURFACE_CLASS[surface] ?? SURFACE_CLASS.panel

  const shouldRender = open && (!portal || portalPosition != null)

  const wrapperClass = portal ? `${originClass} ${className}` : `${inflowPositionClass} ${originClass} ${className}`

  const panel = (
    <motion.div
      ref={panelRef}
      id={id}
      role={role}
      aria-modal={modal || undefined}
      aria-label={label}
      style={portal ? { position: 'fixed', zIndex: PORTAL_Z, ...portalPosition } : undefined}
      className={`${surfaceClass} ${wrapperClass}`}
      {...panelMotion}
    >
      {children}
    </motion.div>
  )

  const tree = <AnimatePresence>{shouldRender && panel}</AnimatePresence>

  return portal ? createPortal(tree, document.body) : tree
}
