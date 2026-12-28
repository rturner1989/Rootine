import type { FormEvent, ReactNode, RefObject } from 'react'
import { useEffect, useId, useRef } from 'react'
import { attempt } from '../../utils/attempt'
import Action from './Action'
import Card from './Card'
import Dialog from './Dialog'

type InitialFocusTarget = 'confirm' | 'cancel'

export type ConfirmDialogProps = {
  open: boolean
  onClose: () => void
  onConfirm?: () => unknown
  title: string
  message?: ReactNode
  children?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  confirmDisabled?: boolean
  loading?: boolean
  loadingLabel?: string
  initialFocus?: InitialFocusTarget
  initialFocusRef?: RefObject<HTMLElement | null>
}

// Destructive flows default focus to Cancel (a11y — prevents accidental
// Enter-deletes). Override via `initialFocus`, or `initialFocusRef` for a child
// input, e.g. a delete dialog's type-to-confirm field, where typing IS the
// safety gate.
function pickFocusTarget(
  hasOwnField: boolean,
  initialFocus: InitialFocusTarget | undefined,
  destructive: boolean,
): InitialFocusTarget | 'custom' {
  if (hasOwnField) return 'custom'
  if (initialFocus) return initialFocus

  return destructive ? 'cancel' : 'confirm'
}

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  confirmDisabled = false,
  loading = false,
  loadingLabel,
  initialFocus,
  initialFocusRef,
}: ConfirmDialogProps) {
  const titleId = useId()
  const messageId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  const focusTarget = pickFocusTarget(initialFocusRef !== undefined, initialFocus, destructive)

  useEffect(() => {
    if (!open) return
    let node: HTMLElement | null
    if (focusTarget === 'custom') node = initialFocusRef?.current ?? null
    else if (focusTarget === 'cancel') node = cancelRef.current
    else node = confirmRef.current
    if (!node) return
    const target = node
    const frame = requestAnimationFrame(() => target.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, focusTarget, initialFocusRef])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (confirmDisabled || loading) return
    // A rejection means the consumer's onConfirm already reported it (toast,
    // log). Stay open so the user can retry.
    const failure = await attempt(async () => {
      await onConfirm?.()
    })
    if (failure) return
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      ariaLabelledBy={titleId}
      ariaDescribedBy={message ? messageId : undefined}
    >
      <Card.Header divider={false}>
        <p id={titleId} className="text-lg font-extrabold text-ink pr-10">
          {title}
        </p>
      </Card.Header>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-4">
        <Card.Body scroll={false} className="flex flex-col gap-4">
          {message && (
            <p id={messageId} className="text-sm text-ink-soft leading-snug">
              {message}
            </p>
          )}
          {children}
        </Card.Body>

        <Card.Footer divider={false} className="flex justify-end gap-2.5">
          <Action ref={cancelRef} type="button" variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Action>
          <Action
            ref={confirmRef}
            type="submit"
            variant={destructive ? 'danger' : 'primary'}
            disabled={confirmDisabled || loading}
          >
            {loading ? (loadingLabel ?? confirmLabel) : confirmLabel}
          </Action>
        </Card.Footer>
      </form>
    </Dialog>
  )
}
