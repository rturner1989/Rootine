import { hashKey, keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { journalCalendarResponseSchema } from '../types/journal'
import { addMonths, gridRange } from '../utils/calendarGrid'

type JournalCalendarFilters = {
  plantIds?: number[] | null
  kinds?: string[] | null
}

type NormalizedCalendarFilters = {
  plantIds: number[] | null
  kinds: string[] | null
}

type DateRange = {
  from: string
  to: string
}

// Canonical filter shape so {} and { plantIds: [], kinds: [] } land in the
// same cache slot for a given window.
function normalizeCalendarFilters(filters: JournalCalendarFilters = {}): NormalizedCalendarFilters {
  return {
    plantIds: filters.plantIds?.length ? [...filters.plantIds].sort((a, b) => a - b) : null,
    kinds: filters.kinds?.length ? [...filters.kinds].sort() : null,
  }
}

function buildQuery({ from, to }: DateRange, filters: NormalizedCalendarFilters): string {
  const params = new URLSearchParams()
  params.set('date_from', from)
  params.set('date_to', to)
  if (filters.plantIds?.length) params.set('plant_ids', filters.plantIds.join(','))
  if (filters.kinds?.length) params.set('kinds', filters.kinds.join(','))
  return params.toString()
}

export function journalCalendarQuery(range: DateRange, filters: JournalCalendarFilters = {}) {
  const normalized = normalizeCalendarFilters(filters)

  return queryOptions({
    queryKey: queryKeys.journal.calendar(range.from, range.to, normalized),
    queryFn: () => request(`/api/v1/journal/calendar?${buildQuery(range, normalized)}`, journalCalendarResponseSchema),
    staleTime: 30_000,
  })
}

// Compact per-day events + scheduled care for a date window (a month grid
// or a single week — the caller passes the range). The window's from/to are
// in the query key, so paging caches each independently and refetches the
// right window — same filter-aware keying the Timeline + Photos use. Single
// fetch, not paginated: the endpoint is uncapped, so a busy window can't
// truncate. keepPreviousData holds the last result through a period change
// instead of flashing a spinner.
export function useJournalCalendar(range: DateRange, filters: JournalCalendarFilters = {}, { enabled = true } = {}) {
  return useQuery({ ...journalCalendarQuery(range, filters), placeholderData: keepPreviousData, enabled })
}

// Paging a month is the calendar's most likely next move, so once the visible
// month has settled its neighbours load in the background and the page turn
// lands on cached data. Waiting for the settle keeps the visible month's
// request first in line.
export function usePrefetchAdjacentMonths(
  month: Date,
  filters: JournalCalendarFilters = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  const queryClient = useQueryClient()
  const neighbours = [-1, 1].map((delta) => journalCalendarQuery(gridRange(addMonths(month, delta)), filters))
  const neighboursHash = hashKey(neighbours.map((query) => query.queryKey))

  // biome-ignore lint/correctness/useExhaustiveDependencies: `neighbours` is rebuilt every render; neighboursHash is its identity
  useEffect(() => {
    if (!enabled) return

    for (const query of neighbours) queryClient.prefetchQuery(query)
  }, [enabled, neighboursHash, queryClient])
}
