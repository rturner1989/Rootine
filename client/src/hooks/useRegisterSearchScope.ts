import { useEffect } from 'react'
import { useSearchActions } from './useSearch'

type UseRegisterSearchScopeOptions = {
  placeholder: string
  hasFilterToClear: boolean
  onClearAll: () => void
}

// Pages call this on mount to declare what the shared search chrome
// (the sidebar's search field) should show on their
// watch. The cleanup function unregisters on unmount, so leaving the
// page reverts the chrome to inactive.
//
// Keep `placeholder` and `onClearAll` referentially stable across
// renders — pass primitive strings and plain functions, which the React
// Compiler keeps stable until what they close over changes. An unstable
// scope object would re-register every render and reset the query.
export function useRegisterSearchScope({
  placeholder,
  hasFilterToClear,
  onClearAll,
}: UseRegisterSearchScopeOptions): void {
  const { registerScope } = useSearchActions()

  useEffect(() => {
    const cleanup = registerScope({ placeholder, hasFilterToClear, onClearAll })
    return cleanup
  }, [registerScope, placeholder, hasFilterToClear, onClearAll])
}
