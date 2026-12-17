import { type FetchQueryOptions, type QueryKey, useQueryClient } from '@tanstack/react-query'
import type { KeyboardEvent, PointerEvent } from 'react'

// On a device that can't hover, pointerenter and focus fire as part of the
// tap that is already navigating, so a prefetch there only races the real
// request.
function hoverUnavailable(): boolean {
  return window.matchMedia('(hover: none)').matches
}

// Warms a query when the user shows intent to open it. prefetchQuery skips
// while the cached entry is fresh and joins an in-flight fetch, so repeat
// hovers and hover-then-click cost one request; it also swallows errors,
// which keeps a failed prefetch invisible until the page asks for real.
export function usePrefetchOnIntent<TQueryFnData, TError, TData, TQueryKey extends QueryKey>(
  query: FetchQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
) {
  const queryClient = useQueryClient()

  function prefetch() {
    if (hoverUnavailable()) return

    queryClient.prefetchQuery(query)
  }

  return {
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return

      prefetch()
    },
    onFocus: prefetch,
  }
}

// For targets whose fetch can spend external quota (species detail runs a
// Perenual refresh), so hover is too speculative: pressing the link is
// commitment, the click lands ~100ms later, and by then the record is usually
// in. Null means nothing to fetch (a search result that isn't saved yet).
export function usePrefetchOnPress<TQueryFnData, TError, TData, TQueryKey extends QueryKey>(
  query: FetchQueryOptions<TQueryFnData, TError, TData, TQueryKey> | null,
) {
  const queryClient = useQueryClient()

  function prefetch() {
    if (query) queryClient.prefetchQuery(query)
  }

  return {
    onPointerDown: prefetch,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Enter') prefetch()
    },
  }
}
