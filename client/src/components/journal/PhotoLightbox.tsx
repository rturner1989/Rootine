import { faChevronLeft, faChevronRight, faTrashCan, faXmark } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import useFocusTrap from '../../hooks/useFocusTrap'
import type { PhotoFeedItem } from '../../types/plantPhoto'
import { formatLongDate } from '../../utils/date/format'
import { isFocusableElement } from '../../utils/isFocusableElement'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import Action from '../ui/Action'
import ActionIcon from '../ui/ActionIcon'

const OVERLAY_MOTION = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

const IMAGE_MOTION = {
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.97, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

export type PhotoLightboxProps = {
  photo: PhotoFeedItem | null
  onClose: () => void
  onDelete?: (photo: PhotoFeedItem) => void
  onPrev: () => void
  onNext: () => void
  hasPrev?: boolean
  hasNext?: boolean
}

// Fullscreen photo viewer. Not a Dialog: that is built on Card, and this fills
// the window.
export default function PhotoLightbox({
  photo,
  onClose,
  onDelete,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}: PhotoLightboxProps) {
  const open = photo != null
  const imageMotion = useReducedMotionConfig() ? fadeOnly(IMAGE_MOTION) : IMAGE_MOTION
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const restoreRef = useRef<Element | null>(null)

  // Focus the close button on open; restore focus to the opener (the
  // clicked tile) on close. Deps [open] only — stepping prev/next keeps
  // open=true so this doesn't re-fire and steal focus mid-browse.
  useEffect(() => {
    if (!open) return
    restoreRef.current = document.activeElement
    const frame = requestAnimationFrame(() => closeRef.current?.focus())
    return () => {
      cancelAnimationFrame(frame)
      const target = restoreRef.current
      if (target && isFocusableElement(target)) target.focus()
    }
  }, [open])

  useFocusTrap(panelRef, open)

  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key === 'ArrowLeft' && hasPrev) {
        onPrev()
        return
      }
      if (event.key === 'ArrowRight' && hasNext) onNext()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose, onPrev, onNext, hasPrev, hasNext])

  return createPortal(
    <AnimatePresence>
      {photo && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 backdrop-blur-sm"
          {...OVERLAY_MOTION}
        >
          {/* Backdrop — mouse click-to-close only. Not tabbable + aria-hidden
              so it stays outside the panel's focus trap and doesn't duplicate
              the labelled close button. Keyboard users dismiss via Escape or
              the close button. */}
          <Action
            variant="unstyled"
            tabIndex={-1}
            aria-hidden="true"
            onClick={onClose}
            className="absolute inset-0 cursor-default"
          />

          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={photo.caption || `Photo of ${photo.plant.nickname}`}
            className="relative flex flex-col items-center gap-3 max-w-[92vw] max-h-[92vh]"
          >
            <div className="absolute -top-1 right-0 -translate-y-full flex items-center gap-2">
              {onDelete && (
                <ActionIcon
                  icon={faTrashCan}
                  label="Delete photo"
                  scheme="floating"
                  size="md"
                  tooltip={false}
                  onClick={() => onDelete(photo)}
                />
              )}
              <ActionIcon
                ref={closeRef}
                icon={faXmark}
                label="Close photo"
                scheme="floating"
                size="md"
                tooltip={false}
                onClick={onClose}
              />
            </div>

            {/* The arrows sit in positioned wrappers: ActionIcon is relative,
                for its tooltip and badge, which would cancel an absolute. */}
            {hasPrev && (
              <div className="absolute top-1/2 -translate-y-1/2 left-0 -translate-x-[120%]">
                <ActionIcon
                  icon={faChevronLeft}
                  label="Previous photo"
                  scheme="floating"
                  size="lg"
                  tooltip={false}
                  onClick={onPrev}
                />
              </div>
            )}
            {hasNext && (
              <div className="absolute top-1/2 -translate-y-1/2 right-0 translate-x-[120%]">
                <ActionIcon
                  icon={faChevronRight}
                  label="Next photo"
                  scheme="floating"
                  size="lg"
                  tooltip={false}
                  onClick={onNext}
                />
              </div>
            )}

            <motion.img
              key={photo.id}
              src={photo.image_url ?? undefined}
              alt={photo.caption || `Photo of ${photo.plant.nickname}`}
              draggable={false}
              className="max-w-full max-h-[80vh] object-contain rounded-md shadow-warm-lg select-none"
              {...imageMotion}
            />

            <div className="text-center text-ink">
              {photo.caption && <p className="text-sm font-medium">{photo.caption}</p>}
              <p className="text-xs text-ink">
                {photo.plant.nickname} · {formatLongDate(photo.taken_at)}
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
