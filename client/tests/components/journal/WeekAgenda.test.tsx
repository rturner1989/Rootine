import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import WeekAgenda from '../../../src/components/journal/WeekAgenda'
import type {
  JournalCalendarSummary,
  JournalEntry,
  JournalIndexResponse,
  ScheduledCareItem,
} from '../../../src/types/journal'
import { EMPTY_KIND_COUNTS } from '../../helpers/journal'

vi.mock('../../../src/api/client', () => ({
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

const WEEK_START = new Date(2026, 11, 14)

function waterEntry(nickname: string, dayOffset: number): JournalEntry {
  return {
    kind: 'water',
    id: `water-${nickname}`,
    occurred_at: new Date(2026, 11, 14 + dayOffset, 12).toISOString(),
    plant: { id: dayOffset, nickname, species: null },
    notes: null,
    narration: null,
  }
}

function servePages(pages: JournalEntry[][]) {
  mockedRequest.mockImplementation(async (url) => {
    const cursor = new URL(String(url), 'http://test').searchParams.get('before')
    const index = cursor ? Number(cursor) : 0
    const nextCursor = index === pages.length - 1 ? null : String(index + 1)
    return {
      entries: pages[index],
      next_cursor: nextCursor,
      summary: EMPTY_SUMMARY,
    } satisfies JournalIndexResponse
  })
}

function renderWeek(scheduled: ScheduledCareItem[] = []) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <WeekAgenda
        weekStart={WEEK_START}
        filters={{ plantIds: [], kinds: [] }}
        today={WEEK_START}
        scheduled={scheduled}
        onUndoRain={vi.fn()}
      />
    </QueryClientProvider>,
  )
}

describe('WeekAgenda', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists entries from every page of the week, not just the first', async () => {
    servePages([[waterEntry('Monty', 0), waterEntry('Fern', 1)], [waterEntry('Cactus', 3)], [waterEntry('Basil', 6)]])
    renderWeek()

    expect(await screen.findByText('Watered Basil')).toBeInTheDocument()
    for (const nickname of ['Monty', 'Fern', 'Cactus']) {
      expect(screen.getByText(`Watered ${nickname}`)).toBeInTheDocument()
    }
  })

  it('keeps the loading status up while later pages are still loading', async () => {
    mockedRequest.mockImplementation(async (url) => {
      if (new URL(String(url), 'http://test').searchParams.get('before')) return new Promise(() => {})
      return {
        entries: [waterEntry('Monty', 0)],
        next_cursor: '1',
        summary: EMPTY_SUMMARY,
      } satisfies JournalIndexResponse
    })
    renderWeek()

    await vi.waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('status')).toHaveTextContent('Loading this week…')
    expect(screen.queryByText('Watered Monty')).not.toBeInTheDocument()
  })

  it('marks a day with overdue care with the xs deep-coral pill', async () => {
    servePages([[waterEntry('Monty', 0)]])
    renderWeek([
      {
        date: '2026-12-14',
        kind: 'water',
        state: 'overdue',
        overdue_since: '2026-12-12',
        plant_id: 1,
        plant_nickname: 'Monty',
      },
    ])

    await screen.findByText('Watered Monty')
    const pill = screen.getByText('Overdue')
    expect(pill).toHaveClass('bg-coral-deep', 'text-paper', 'text-[9px]', 'leading-none')
  })
})
