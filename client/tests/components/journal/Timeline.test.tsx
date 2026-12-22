import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import Timeline from '../../../src/components/journal/Timeline'
import type { JournalCalendarSummary, JournalIndexResponse } from '../../../src/types/journal'
import { EMPTY_KIND_COUNTS } from '../../helpers/journal'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

const EMPTY_SUMMARY = {
  entry_count: 0,
  plant_count: 0,
  kind_counts: EMPTY_KIND_COUNTS,
  top_plants: [],
  streak: { days: 0 },
} satisfies JournalCalendarSummary

const ONE_ENTRY = {
  entries: [
    {
      kind: 'water',
      id: 'water-1',
      occurred_at: new Date().toISOString(),
      plant: { id: 1, nickname: 'Monty', species: null },
      notes: null,
      narration: null,
    },
  ],
  next_cursor: null,
  summary: EMPTY_SUMMARY,
} satisfies JournalIndexResponse

function renderTimeline() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Timeline
          filters={{ plantIds: [], kinds: [], dateFrom: null, dateTo: null }}
          hasActiveFilter={false}
          today={new Date()}
          onUndoRain={vi.fn()}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...view, client }
}

describe('Timeline', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows entry-row placeholders in a busy region while the journal first loads', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))
    renderTimeline()

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading your journal…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('keeps the entries on screen without placeholders while it refetches', async () => {
    mockedRequest.mockResolvedValue(ONE_ENTRY)
    const { client } = renderTimeline()
    expect(await screen.findByText('Watered Monty')).toBeInTheDocument()

    mockedRequest.mockReturnValue(new Promise(() => {}))
    await act(() => {
      client.invalidateQueries()
    })
    await waitFor(() => expect(client.isFetching()).toBeGreaterThan(0))

    expect(screen.getByText('Watered Monty')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
