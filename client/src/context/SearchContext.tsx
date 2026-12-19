import { createContext, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)

type SearchScope = {
  placeholder?: string
  hasFilterToClear?: boolean
  onClearAll?: () => void
}

type SearchActionsContextValue = {
  isActive: boolean
  placeholder: string
  hasFilterToClear: boolean
  setQuery: (query: string) => void
  clearAll: () => void
  registerScope: (scope: SearchScope) => () => void
  focusSearchRef: RefObject<(() => void) | null>
}

type SearchStateContextValue = {
  query: string
}

// Two contexts to avoid fan-out: actions/scope rarely change (page
// register/unregister), state changes per keystroke. Consumers subscribe
// only to what they read so chrome that ignores the query isn't
// re-rendered on every keystroke.
const SearchActionsContext = createContext<SearchActionsContextValue | null>(null)
const SearchStateContext = createContext<SearchStateContextValue | null>(null)

const DEFAULT_PLACEHOLDER = 'Search…'

export { SearchActionsContext, SearchStateContext }

export function SearchProvider({ children }: { children: ReactNode }) {
  const [scope, setScope] = useState<SearchScope | null>(null)
  const [query, setQuery] = useState('')
  // The sidebar fills this in: it knows which of its search fields is on
  // screen (the full sidebar's input, or the rail's popover).
  const focusSearchRef = useRef<(() => void) | null>(null)
  const isActive = scope !== null

  useEffect(() => {
    if (!isActive) return
    function handleKey(event: KeyboardEvent) {
      const cmdK = (isMac ? event.metaKey : event.ctrlKey) && event.key.toLowerCase() === 'k'
      if (!cmdK) return
      event.preventDefault()
      focusSearchRef.current?.()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [isActive])

  const registerScope = (nextScope: SearchScope) => {
    setScope(nextScope)
    return () => {
      setScope((current) => (current === nextScope ? null : current))
      setQuery('')
    }
  }

  const clearAll = () => {
    setQuery('')
    scope?.onClearAll?.()
  }

  const actionsValue = {
    isActive,
    placeholder: scope?.placeholder ?? DEFAULT_PLACEHOLDER,
    hasFilterToClear: Boolean(scope?.hasFilterToClear),
    setQuery,
    clearAll,
    registerScope,
    focusSearchRef,
  }

  const stateValue = { query }

  return (
    <SearchActionsContext.Provider value={actionsValue}>
      <SearchStateContext.Provider value={stateValue}>{children}</SearchStateContext.Provider>
    </SearchActionsContext.Provider>
  )
}
