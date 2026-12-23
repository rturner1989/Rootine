import { useState } from 'react'

export type DialogState = {
  isOpen: boolean
  openKey: number
  open: () => void
  close: () => void
}

// Open and closed for a dialog any page can open. `openKey` goes up on each
// open: key the dialog's contents on it and they start fresh every time, yet
// stay put through the closing animation.
export function useDialogState(): DialogState {
  const [state, setState] = useState({ isOpen: false, openKey: 0 })

  const open = () => setState((previous) => ({ isOpen: true, openKey: previous.openKey + 1 }))
  const close = () => setState((previous) => ({ ...previous, isOpen: false }))

  return { ...state, open, close }
}
