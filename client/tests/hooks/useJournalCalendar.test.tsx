import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { useJournalCalendar, usePrefetchAdjacentMonths } from '../../src/hooks/useJournalCalendar'
import type { JournalCalendarResponse, JournalCalendarSummary } from '../../src/types/journal'
import { gridRange } from '../../src/utils/journal/calendarGrid'
import { EMPTY_KIND_COUNTS } from '../helpers/journal'

// useJournalCalendar only reads `request` — the mock omits setAccessToken/getAccessToken.
vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

function makeWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 120_000 } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const lastUrl = (): string => (mockedRequest.mock.calls.at(-1)?.[0] as string) ?? ''

// journalCalendarResponseSchema requires a summary envelope alongside
// events/scheduled — same shape JournalStream#summary always ships.
const EMPTY_SUMMARY = {
  entry_count: 0,
  plant_count: 0,
  kind_counts: EMPTY_KIND_COUNTS,
  top_plants: [],
  streak: { days: 0 },
} satisfies JournalCalendarSummary

describe('useJournalCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requests the given window', async () => {
    mockedRequest.mockResolvedValue({
      events: [],
      scheduled: [],
      summary: EMPTY_SUMMARY,
    } satisfies JournalCalendarResponse)
    const { result } = renderHook(() => useJournalCalendar({ from: '2025-09-01', to: '2025-10-12' }), {
      wrapper: makeWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(lastUrl()).toContain('/api/v1/journal/calendar?')
    expect(lastUrl()).toContain('date_from=2025-09-01')
    expect(lastUrl()).toContain('date_to=2025-10-12')
    expect(lastUrl()).not.toContain('plant_ids')
    expect(lastUrl()).not.toContain('kinds')
  })

  it('passes the plant and kind filters through', async () => {
    mockedRequest.mockResolvedValue({
      events: [],
      scheduled: [],
      summary: EMPTY_SUMMARY,
    } satisfies JournalCalendarResponse)
    const { result } = renderHook(
      () => useJournalCalendar({ from: '2025-09-01', to: '2025-09-07' }, { plantIds: [42], kinds: ['water'] }),
      { wrapper: makeWrapper() },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(lastUrl()).toContain('plant_ids=42')
    expect(lastUrl()).toContain('kinds=water')
  })

  it('keys each window to itself so paging refetches', async () => {
    mockedRequest.mockResolvedValue({
      events: [],
      scheduled: [],
      summary: EMPTY_SUMMARY,
    } satisfies JournalCalendarResponse)
    const { result, rerender } = renderHook(({ range }) => useJournalCalendar(range), {
      wrapper: makeWrapper(),
      initialProps: { range: { from: '2025-09-01', to: '2025-10-12' } },
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    rerender({ range: { from: '2025-09-29', to: '2025-11-09' } })
    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(2))
    expect(lastUrl()).toContain('date_from=2025-09-29')
  })
})

describe('usePrefetchAdjacentMonths', () => {
  const EMPTY_RESPONSE = { events: [], scheduled: [], summary: EMPTY_SUMMARY } satisfies JournalCalendarResponse
  const requestedFroms = () =>
    mockedRequest.mock.calls.map(([url]) => new URLSearchParams(String(url).split('?')[1]).get('date_from'))

  beforeEach(() => {
    vi.clearAllMocks()
    mockedRequest.mockResolvedValue(EMPTY_RESPONSE)
  })

  // Mirrors Entries' wiring: the neighbours wait for the visible month to settle.
  function useMonthCalendar(month: Date, filters = {}) {
    const current = useJournalCalendar(gridRange(month), filters)
    usePrefetchAdjacentMonths(month, filters, { enabled: current.isSuccess && !current.isPlaceholderData })
    return current
  }

  it('loads the previous and next month grids once the visible month settles', async () => {
    const september = new Date(2025, 8, 15)
    renderHook(() => useMonthCalendar(september, { kinds: ['water'] }), { wrapper: makeWrapper() })

    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(3))
    expect(requestedFroms()).toEqual([
      gridRange(september).from,
      gridRange(new Date(2025, 7, 1)).from,
      gridRange(new Date(2025, 9, 1)).from,
    ])
    for (const [url] of mockedRequest.mock.calls) expect(url).toContain('kinds=water')
  })

  it('fetches nothing while disabled', async () => {
    renderHook(() => usePrefetchAdjacentMonths(new Date(2025, 8, 15), {}, { enabled: false }), {
      wrapper: makeWrapper(),
    })

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(mockedRequest).not.toHaveBeenCalled()
  })

  it('pages onto a prefetched month without waiting on its request', async () => {
    const { result, rerender } = renderHook(({ month }) => useMonthCalendar(month), {
      wrapper: makeWrapper(),
      initialProps: { month: new Date(2025, 8, 15) },
    })
    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    rerender({ month: new Date(2025, 9, 1) })

    expect(result.current.isPlaceholderData).toBe(false)
    expect(result.current.isFetching).toBe(false)
    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(4))
    expect(requestedFroms().at(-1)).toBe(gridRange(new Date(2025, 10, 1)).from)
  })
})
