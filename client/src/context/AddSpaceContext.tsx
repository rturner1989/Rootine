import { createContext, type ReactNode } from 'react'
import { type DialogState, useDialogState } from '../hooks/useDialogState'

const AddSpaceContext = createContext<DialogState | null>(null)

export default AddSpaceContext

export function AddSpaceProvider({ children }: { children: ReactNode }) {
  const dialogState = useDialogState()

  return <AddSpaceContext.Provider value={dialogState}>{children}</AddSpaceContext.Provider>
}
