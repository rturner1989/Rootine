import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import Entries from '../../../src/components/journal/Entries'
import type { JournalCalendarResponse } from '../../../src/types/journal'
import { gridRange } from '../../../src/utils/calendarGrid'
import { EMPTY_KIND_COUNTS } from '../../helpers/journal'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

const EMPTY_RESPONSE = {
  events: [],
  scheduled: [],
  summary: {
    entry_count: 0,
    plant_count: 0,
    kind_counts: EMPTY_KIND_COUNTS,
    top_plants: [],
    streak: { days: 0 },
  },
} satisfies JournalCalendarResponse

const calendarFroms = () =>
  mockedRequest.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.startsWith('/api/v1/journal/calendar'))
    .map((url) => new URLSearchParams(url.split('?')[1]).get('date_from'))

function renderEntries() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Entries plantId={3} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Entries month view', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2025, 8, 15))
    mockedRequest.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('loads the visible month first, then its neighbours', async () => {
    const visibleFrom = gridRange(new Date(2025, 8, 1)).from
    let settleVisibleMonth: (response: JournalCalendarResponse) => void = () => {}
    mockedRequest.mockImplementation((url) => {
      if (String(url).includes(`date_from=${visibleFrom}`)) {
        return new Promise((resolve) => {
          settleVisibleMonth = resolve
        })
      }
      if (String(url).startsWith('/api/v1/journal/calendar')) return Promise.resolve(EMPTY_RESPONSE)
      return Promise.resolve([])
    })
    renderEntries()

    await waitFor(() => expect(calendarFroms()).toEqual([visibleFrom]))

    settleVisibleMonth(EMPTY_RESPONSE)

    await waitFor(() =>
      expect(calendarFroms()).toEqual([
        visibleFrom,
        gridRange(new Date(2025, 7, 1)).from,
        gridRange(new Date(2025, 9, 1)).from,
      ]),
    )
    expect(screen.getByText('September 2025')).toBeInTheDocument()
  })
})
