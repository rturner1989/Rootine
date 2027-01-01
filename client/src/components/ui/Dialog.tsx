import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useEffect, useEffectEvent, useId, useInsertionEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
// biome-ignore lint/style/noRestrictedImports: useFocusTrap is app-agnostic; hooks/ owns every hook
import useFocusTrap from '../../hooks/useFocusTrap'
import { focusMain } from '../../utils/focus'
import { isFocusableElement } from '../../utils/isFocusableElement'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import ActionIcon from './ActionIcon'
import AnimatedHeight from './AnimatedHeight'
import Card, { type CardVariant } from './Card'
import Heading from './Heading'

// motion.create(Card) infers Props from Card's own component signature —
// TypeScript resolves the MotionComponent conditional type to the
// ComponentType branch (not the DOMMotionComponents["div"] branch) because
// Card isn't a string/tag-name argument, so no cast is needed to keep
// CardProps alongside Motion's animation props.
const MotionCard = motion.create(Card)

// Modal only while open: one fading out has given focus back, and holds the page
// from nobody (utils/focus.ts asks).
function DialogSurface(props: ComponentProps<typeof MotionCard>) {
  const isPresent = useIsPresent()
  return <MotionCard role="dialog" aria-modal={isPresent} {...props} />
}

const overlayMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

const centerCardMotion = {
  initial: { opacity: 0, y: 16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 16, scale: 0.98, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

const rightDrawerMotion = {
  initial: { x: '100%' },
  animate: { x: 0 },
  exit: { x: '100%', transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

// A menu goes once the dialog takes focus, and the focused item with it, so
// focus returns to the button that opened the menu. The plant page's action
// wheel is a menu with no button: it stays, so focus returns to its item.
function focusToRestore(): Element | null {
  const focused = document.activeElement
  // biome-ignore lint/plugin: focus can sit in any menu in the app, and only the focused element says which
  const menu = focused?.closest('[role="menu"]')
  if (!menu?.id) return focused
  // biome-ignore lint/plugin: the menu's button can be in any tree, and a ui/ primitive can't read app context to be told of it
  return document.querySelector(`[aria-controls="${menu.id}"]`) ?? focused
}

// What opened the dialog can be gone by the time it closes: an empty state's
// button, once the first record exists. Focus then goes to the page.
function returnFocus(target: Element | null): void {
  if (target?.isConnected && isFocusableElement(target)) {
    target.focus()
    return
  }
  focusMain()
}

export type DialogPlacement = 'center' | 'right'

// children are Card.Header / Card.Body / Card.Footer directly: Dialog IS a
// Card, so consumers never wrap them in another one.
//
// A centred dialog follows its content's height smoothly once it is open.
// `animateHeight={false}` is for a fixed-height one (AddPlantDialog), and one
// whose content already animates its own (WizardDialog), as the two would chase
// each other.
export type DialogProps = {
  open: boolean
  onClose?: () => void
  title?: string
  ariaLabelledBy?: string
  ariaDescribedBy?: string
  children?: ReactNode
  className?: string
  placement?: DialogPlacement
  scrim?: boolean
  cardVariant?: CardVariant
  animateHeight?: boolean
}

export default function Dialog({
  open,
  onClose,
  title,
  ariaLabelledBy,
  ariaDescribedBy,
  children,
  className = '',
  placement = 'center',
  scrim,
  cardVariant = 'solid',
  animateHeight = true,
}: DialogProps) {
  const isRight = placement === 'right'
  // Center placement defaults to a dimmed scrim. Right drawer defaults to
  // no scrim (Mac-notification-centre style — main content visible behind)
  // but stays click-to-close via a transparent overlay.
  const showScrim = scrim ?? !isRight
  const cardRef = useRef<HTMLDivElement>(null)
  const previouslyFocusedRef = useRef<Element | null>(null)
  const onCloseRef = useRef(onClose)
  const titleId = useId()
  const surfaceMotion = isRight ? rightDrawerMotion : centerCardMotion
  const cardMotion = useReducedMotionConfig() ? fadeOnly(surfaceMotion) : surfaceMotion

  useEffect(() => {
    onCloseRef.current = onClose
  })

  // Blur the focused element BEFORE flipping `open` to false. On iOS
  // the keyboard belongs to whichever input has focus; closing the
  // dialog while a text input is focused makes the keyboard flicker
  // open/closed during the unmount. Blurring first dismisses the
  // keyboard cleanly, then we run the consumer's onClose.
  const requestClose = () => {
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      typeof document.activeElement.blur === 'function'
    ) {
      document.activeElement.blur()
    }
    onCloseRef.current?.()
  }

  const hasAnimatedHeight = animateHeight && !isRight
  const contentLayout = 'flex flex-col min-h-0 p-6 gap-4'

  const closeOnEscape = useEffectEvent(requestClose)

  // Tab-wrap lives in useFocusTrap; this effect owns the rest of the
  // modal focus contract — Escape to close, initial focus into the card,
  // and restoring focus to the previously-focused node on close.
  useFocusTrap(cardRef, open)

  // What opened the dialog is read twice. Here, in the only effect that runs
  // before a field with autoFocus takes focus; and again below, for a popover
  // that hands focus back to its own trigger as it makes way for the dialog.
  useInsertionEffect(() => {
    if (open) previouslyFocusedRef.current = focusToRestore()
  }, [open])

  useEffect(() => {
    if (!open) return
    if (!cardRef.current?.contains(document.activeElement)) previouslyFocusedRef.current = focusToRestore()
    cardRef.current?.focus()

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') closeOnEscape()
    }
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('keydown', handleEscape)
      returnFocus(previouslyFocusedRef.current)
    }
  }, [open])

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="dialog-root">
          <motion.button
            type="button"
            aria-label="Close dialog"
            className={showScrim ? 'dialog-overlay' : 'dialog-overlay dialog-overlay-transparent'}
            onClick={requestClose}
            {...overlayMotion}
          />
          <div className={isRight ? 'dialog-content dialog-content-right' : 'dialog-content'}>
            <DialogSurface
              ref={cardRef}
              aria-labelledby={ariaLabelledBy ?? (title ? titleId : undefined)}
              aria-describedby={ariaDescribedBy}
              tabIndex={-1}
              variant={cardVariant}
              className={`relative shadow-[var(--shadow-md)] outline-none ${hasAnimatedHeight ? '' : contentLayout} ${className}`}
              {...cardMotion}
            >
              {title && !ariaLabelledBy && (
                <Heading as="h2" variant="card" id={titleId} className="sr-only">
                  {title}
                </Heading>
              )}
              {/* Close button rendered before children so it lands first
                  in the focus-trap tab order — keyboard users escape
                  with one Tab + Enter, no full content cycle. */}
              <div className="absolute right-3 top-3 z-10">
                <ActionIcon
                  icon={faXmark}
                  label={title ? `Close ${title}` : 'Close'}
                  onClick={requestClose}
                  tooltip={false}
                />
              </div>
              {hasAnimatedHeight ? (
                <AnimatedHeight>
                  <div className={`dialog-body ${contentLayout}`}>{children}</div>
                </AnimatedHeight>
              ) : (
                children
              )}
            </DialogSurface>
          </div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
