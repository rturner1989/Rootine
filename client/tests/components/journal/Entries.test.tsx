import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import Entries from '../../../src/components/journal/Entries'
import { ToastProvider } from '../../../src/context/ToastContext'
import type { JournalCalendarResponse } from '../../../src/types/journal'
import { gridRange } from '../../../src/utils/journal/calendarGrid'
import { EMPTY_KIND_COUNTS, rainEntry } from '../../helpers/journal'

const clock = vi.hoisted(() => ({ today: '2025-09-15' }))

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../../src/hooks/useToday', () => ({ useToday: () => clock.today }))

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

function entriesTree(queryClient: QueryClient) {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ToastProvider>
          <Entries plantId={3} />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

function renderEntries() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return { queryClient, ...render(entriesTree(queryClient)) }
}

describe('Entries month view', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2025, 8, 15))
    clock.today = '2025-09-15'
    mockedRequest.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps the overdue badge on the new day when the page is left open past midnight', async () => {
    mockedRequest.mockImplementation((url) => {
      if (!String(url).startsWith('/api/v1/journal/calendar')) return Promise.resolve([])

      return Promise.resolve({
        ...EMPTY_RESPONSE,
        scheduled: [
          {
            kind: 'water',
            date: clock.today,
            state: 'overdue',
            overdue_since: '2025-09-12',
            plant_id: 3,
            plant_nickname: 'Fern',
          },
        ],
      })
    })
    const { queryClient, rerender } = renderEntries()
    expect(await screen.findByText('1 overdue')).toBeInTheDocument()

    vi.setSystemTime(new Date(2025, 8, 16))
    clock.today = '2025-09-16'
    await act(() => queryClient.invalidateQueries())
    rerender(entriesTree(queryClient))

    expect(await screen.findByText('1 overdue')).toBeInTheDocument()
  })

  it("opens on the profile zone's month when the device is still in the last one", async () => {
    vi.setSystemTime(new Date(2025, 8, 30, 17))
    clock.today = '2025-10-01'
    mockedRequest.mockImplementation((url) =>
      Promise.resolve(String(url).startsWith('/api/v1/journal/calendar') ? EMPTY_RESPONSE : []),
    )
    renderEntries()

    await waitFor(() => expect(calendarFroms()[0]).toBe(gridRange(new Date(2025, 9, 1)).from))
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

  it('starts focus on the day, not its undo, and swaps the popover for the confirm', async () => {
    const user = userEvent.setup()
    const rain = rainEntry(['Olive'], { occurred_at: new Date(2025, 8, 10, 12).toISOString() })
    mockedRequest.mockImplementation(async (url) =>
      String(url).startsWith('/api/v1/journal/calendar')
        ? EMPTY_RESPONSE
        : { entries: [rain], next_cursor: null, summary: EMPTY_RESPONSE.summary },
    )
    renderEntries()
    const day = await screen.findByRole('button', { name: /10 September|September 10/ })

    await user.click(day)
    await screen.findByRole('button', { name: /^It didn't rain here/ })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(day)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(document.activeElement).toHaveTextContent(/10 September|September 10/)
    await user.click(await screen.findByRole('button', { name: /^It didn't rain here/ }))

    expect(await screen.findByRole('dialog', { name: "It didn't rain here?" })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))

    await user.keyboard('{Escape}')
    await waitFor(() => expect(day).toHaveFocus())
  })
})
