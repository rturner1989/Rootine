import { useContext } from 'react'
import { SearchActionsContext, SearchStateContext } from '../context/SearchContext'

// Re-renders only when actions/scope change (page register, drawer
// toggle handlers, scope props). Use for chrome that doesn't read the
// live query.
export function useSearchActions() {
  const value = useContext(SearchActionsContext)
  if (!value) {
    throw new Error('useSearchActions must be used inside a <SearchProvider>')
  }
  return value
}

// Re-renders on every keystroke. Use only where the query value or
// drawer-open flag is read for filtering / rendering.
export function useSearchState() {
  const value = useContext(SearchStateContext)
  if (!value) {
    throw new Error('useSearchState must be used inside a <SearchProvider>')
  }
  return value
}

// For consumers that need both. Re-renders when either context updates.
export function useSearch() {
  return { ...useSearchActions(), ...useSearchState() }
}
