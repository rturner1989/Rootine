import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../../src/api/client'
import DayDetail from '../../../../src/components/journal/calendar/DayDetail'
import type { JournalCalendarSummary, JournalEntry, JournalIndexResponse } from '../../../../src/types/journal'
import { EMPTY_KIND_COUNTS } from '../../../helpers/journal'

vi.mock('../../../../src/api/client', () => ({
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

const DAY = new Date(2026, 11, 14)

function waterEntry(nickname: string): JournalEntry {
  return {
    kind: 'water',
    id: `water-${nickname}`,
    occurred_at: new Date(2026, 11, 14, 12).toISOString(),
    plant: { id: 1, nickname, species: null },
    notes: null,
    narration: null,
  }
}

function renderDay() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <DayDetail date={DAY} filters={{ plantIds: [], kinds: [] }} onUndoRain={vi.fn()} />
    </QueryClientProvider>,
  )
}

describe('DayDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows entry-row placeholders in a busy region while the day loads', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))
    renderDay()

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading this day…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('lists entries from both pages of a busy day', async () => {
    mockedRequest.mockImplementation(async (url) => {
      const cursor = new URL(String(url), 'http://test').searchParams.get('before')
      if (cursor) {
        return {
          entries: [waterEntry('Fern')],
          next_cursor: null,
          summary: EMPTY_SUMMARY,
        } satisfies JournalIndexResponse
      }
      return { entries: [waterEntry('Monty')], next_cursor: '1', summary: EMPTY_SUMMARY } satisfies JournalIndexResponse
    })
    renderDay()

    expect(await screen.findByText('Watered Fern')).toBeInTheDocument()
    expect(screen.getByText('Watered Monty')).toBeInTheDocument()
    expect(mockedRequest).toHaveBeenCalledTimes(2)
  })

  it('makes one request when the day fits in a single page', async () => {
    mockedRequest.mockResolvedValue({
      entries: [waterEntry('Monty')],
      next_cursor: null,
      summary: EMPTY_SUMMARY,
    } satisfies JournalIndexResponse)
    renderDay()

    expect(await screen.findByText('Watered Monty')).toBeInTheDocument()
    expect(mockedRequest).toHaveBeenCalledTimes(1)
  })
})
