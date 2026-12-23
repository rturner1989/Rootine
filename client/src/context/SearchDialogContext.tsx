import { createContext, type ReactNode } from 'react'
import { type DialogState, useDialogState } from '../hooks/useDialogState'

const SearchDialogContext = createContext<DialogState | null>(null)

export default SearchDialogContext

export function SearchDialogProvider({ children }: { children: ReactNode }) {
  const dialogState = useDialogState()

  return <SearchDialogContext.Provider value={dialogState}>{children}</SearchDialogContext.Provider>
}
