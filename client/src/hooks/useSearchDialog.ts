import { useContext } from 'react'
import SearchDialogContext from '../context/SearchDialogContext'

export function useSearchDialog() {
  const value = useContext(SearchDialogContext)
  if (!value) {
    throw new Error('useSearchDialog must be used inside a <SearchDialogProvider>')
  }
  return value
}
