import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { type ReactNode, StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { normalizeJournalFilters } from '../../src/hooks/useJournal'
import { useJournalWindow } from '../../src/hooks/useJournalWindow'
import type { JournalCalendarSummary, JournalEntry, JournalIndexResponse } from '../../src/types/journal'
import { EMPTY_KIND_COUNTS } from '../helpers/journal'

vi.mock('../../src/api/client', () => ({
  request: vi.fn(),
}))

const mockedRequest = vi.mocked(request)

const EMPTY_SUMMARY = {
  entry_count: 0,
  plant_count: 0,
  kind_counts: EMPTY_KIND_COUNTS,
  top_plants: [],
  streak: { days: 0 },
} satisfies JournalCalendarSummary

function waterEntry(id: string): JournalEntry {
  return { kind: 'water', id, occurred_at: '2026-12-14T09:00:00Z', plant: null, notes: null, narration: null }
}

// Serves pages keyed by the `before` cursor, so the mock answers the same
// way however many times (or in whatever order) a page is requested.
function servePages(pages: JournalEntry[][]) {
  mockedRequest.mockImplementation(async (url) => {
    const cursor = new URL(String(url), 'http://test').searchParams.get('before')
    const index = cursor ? Number(cursor) : 0
    const isLast = index === pages.length - 1
    return {
      entries: pages[index],
      next_cursor: isLast ? null : String(index + 1),
      summary: EMPTY_SUMMARY,
    } satisfies JournalIndexResponse
  })
}

function makeWrapper({
  strict = false,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
} = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const tree = <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    return strict ? <StrictMode>{tree}</StrictMode> : tree
  }
}

const WINDOW = { dateFrom: '2026-12-14T00:00:00Z', dateTo: '2026-12-20T23:59:59Z' }

describe('useJournalWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('walks every page of the window and returns all their entries', async () => {
    servePages([[waterEntry('a')], [waterEntry('b')], [waterEntry('c')]])
    const { result } = renderHook(() => useJournalWindow(WINDOW), { wrapper: makeWrapper() })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
    expect(mockedRequest).toHaveBeenCalledTimes(3)
  })

  it('stays loading until the last page has arrived', async () => {
    let releaseLastPage: () => void = () => {}
    const lastPageHeld = new Promise<void>((resolve) => {
      releaseLastPage = resolve
    })
    mockedRequest.mockImplementation(async (url) => {
      if (new URL(String(url), 'http://test').searchParams.get('before')) {
        await lastPageHeld
        return { entries: [waterEntry('b')], next_cursor: null, summary: EMPTY_SUMMARY } satisfies JournalIndexResponse
      }
      return { entries: [waterEntry('a')], next_cursor: '1', summary: EMPTY_SUMMARY } satisfies JournalIndexResponse
    })
    const { result } = renderHook(() => useJournalWindow(WINDOW), { wrapper: makeWrapper() })

    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(2))
    expect(result.current.isLoading).toBe(true)

    releaseLastPage()
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries.map((entry) => entry.id)).toEqual(['a', 'b'])
  })

  it('makes a single request when the first page is the whole window', async () => {
    servePages([[waterEntry('a')]])
    const { result } = renderHook(() => useJournalWindow(WINDOW), { wrapper: makeWrapper() })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries).toHaveLength(1)
    expect(mockedRequest).toHaveBeenCalledTimes(1)
  })

  it('requests each remaining page once when StrictMode double-runs the mount effect', async () => {
    servePages([[waterEntry('a')], [waterEntry('b')], [waterEntry('c')]])
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(queryKeys.journal.list(normalizeJournalFilters(WINDOW)), {
      pages: [{ entries: [waterEntry('a')], next_cursor: '1', summary: EMPTY_SUMMARY }],
      pageParams: [null],
    })
    const { result } = renderHook(() => useJournalWindow(WINDOW), {
      wrapper: makeWrapper({ strict: true, queryClient }),
    })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const cursors = mockedRequest.mock.calls.map(([url]) =>
      new URL(String(url), 'http://test').searchParams.get('before'),
    )
    expect(cursors).toEqual(['1', '2'])
    expect(result.current.entries.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
  })

  it('stops walking and surfaces the error when a later page fails', async () => {
    mockedRequest.mockImplementation(async (url) => {
      if (new URL(String(url), 'http://test').searchParams.get('before')) throw new Error('boom')
      return { entries: [waterEntry('a')], next_cursor: '1', summary: EMPTY_SUMMARY } satisfies JournalIndexResponse
    })
    const { result } = renderHook(() => useJournalWindow(WINDOW), { wrapper: makeWrapper() })

    await waitFor(() => expect(result.current.error).toBeTruthy())
    expect(result.current.isLoading).toBe(false)
    expect(mockedRequest).toHaveBeenCalledTimes(2)
  })
})
