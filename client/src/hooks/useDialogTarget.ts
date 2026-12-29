import { useRef, useState } from 'react'

export type OpenDialog<Target> = Target & { isOpen: boolean; key: number }

export type DialogTarget<Target> = {
  dialog: OpenDialog<Target> | null
  open: (target: Target) => void
  close: () => void
  wasDismissed: () => boolean
}

// A dialog opened on one record at a time. The record stays through the closing
// animation, and the key goes up on each opening so the form starts fresh.
// close() closes the dialog it was handed to and no other: one dismissed while
// saving still asks to close when its answer arrives, by when another may be open.
export function useDialogTarget<Target extends object>(): DialogTarget<Target> {
  const [dialog, setDialog] = useState<OpenDialog<Target> | null>(null)
  const lastClosedKeyRef = useRef(0)

  function open(target: Target): void {
    setDialog((previous) => ({ ...target, isOpen: true, key: (previous?.key ?? 0) + 1 }))
  }

  function close(): void {
    if (dialog) lastClosedKeyRef.current = Math.max(lastClosedKeyRef.current, dialog.key)
    setDialog((current) => (current && current.key === dialog?.key ? { ...current, isOpen: false } : current))
  }

  // Whether the person closed this opening before its answer came back.
  function wasDismissed(): boolean {
    return dialog !== null && lastClosedKeyRef.current >= dialog.key
  }

  return { dialog, open, close, wasDismissed }
}
