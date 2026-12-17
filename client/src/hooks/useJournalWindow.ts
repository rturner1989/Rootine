import { useEffect } from 'react'
import { type JournalFilters, useJournal } from './useJournal'

// For bounded windows (a week, a day) that must show every entry: walks
// useJournal's pages until next_cursor runs out, and reports loading until
// it does so a partial window never reads as complete. Unbounded lists
// should infinite-scroll useJournal instead.
export function useJournalWindow(filters: JournalFilters) {
  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage } =
    useJournal(filters)
  const hasMorePages = hasNextPage && !error && !isPlaceholderData
  const pageCount = data?.pages.length ?? 0

  // Keyed on pageCount, not just isFetchingNextPage: a fast page can land in
  // the same batched render as its fetch start, so the fetching flag never
  // visibly flips and the effect would stall after page 2.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pageCount is the re-run trigger, read nowhere inside
  useEffect(() => {
    if (!hasMorePages || isFetchingNextPage) return

    // cancelRefetch: false joins an in-flight page fetch instead of cancelling
    // and restarting it if the effect re-fires mid-fetch (StrictMode remount).
    fetchNextPage({ cancelRefetch: false })
  }, [hasMorePages, isFetchingNextPage, fetchNextPage, pageCount])

  return {
    entries: data?.pages.flatMap((page) => page.entries) ?? [],
    isLoading: isLoading || hasMorePages,
    error,
    refetch,
  }
}
