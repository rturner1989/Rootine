import { type FetchQueryOptions, type QueryKey, useQueryClient } from '@tanstack/react-query'
import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'

// Long enough to cover a normal load (a species record takes ~300ms in dev),
// short enough that a slow one still feels like the click did something.
const MAX_WAIT_MS = 400

// Keeps the current page on screen until the target's data is in, then
// navigates, so the new page arrives with content instead of a blank frame
// or a skeleton that vanishes a moment later. A slow load gives up waiting
// and navigates to the page's own skeleton. Modified and non-primary clicks
// are left to the browser (open in a new tab). Null means navigate normally.
export function useOpenWhenReady<TQueryFnData, TError, TData, TQueryKey extends QueryKey>(
  query: FetchQueryOptions<TQueryFnData, TError, TData, TQueryKey> | null,
  to: string,
) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (!query || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    event.preventDefault()
    const loaded = queryClient.ensureQueryData(query).catch(() => undefined)
    const timedOut = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))
    Promise.race([loaded, timedOut]).then(() => navigate(to))
  }
}
