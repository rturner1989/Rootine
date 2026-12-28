import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import StatsRail from '../../../src/components/journal/StatsRail'
import type { JournalCalendarSummary } from '../../../src/types/journal'
import { EMPTY_KIND_COUNTS } from '../../helpers/journal'

const SUMMARY = {
  entry_count: 6,
  plant_count: 2,
  kind_counts: { care: 4 },
  top_plants: [{ id: 1, nickname: 'Fern', count: 4, image_url: null }],
  streak: { days: 3 },
} as unknown as JournalCalendarSummary

describe('StatsRail', () => {
  // Before the summary arrives the rail has no numbers to show; zeros and
  // "No plants in view" would read as a real, empty result.
  it('shows placeholders, not empty-state copy, while the summary is loading', () => {
    const { container } = render(
      <MemoryRouter>
        <StatsRail summary={undefined} />
      </MemoryRouter>,
    )

    expect(screen.queryByText('0')).not.toBeInTheDocument()
    expect(screen.queryByText(/No plants in view/)).not.toBeInTheDocument()
    expect(screen.queryByText(/No active streak/)).not.toBeInTheDocument()
    expect(container.querySelectorAll('.skeleton-shimmer').length).toBeGreaterThan(0)
  })

  it('shows the counts once the summary is there', () => {
    render(
      <MemoryRouter>
        <StatsRail summary={SUMMARY} />
      </MemoryRouter>,
    )

    expect(screen.getByText('6')).toBeInTheDocument()
    expect(screen.getByText('Fern')).toBeInTheDocument()
  })

  it('names each active plant with its entry count, singular and plural', () => {
    render(
      <MemoryRouter>
        <StatsRail
          summary={{
            ...SUMMARY,
            top_plants: [
              { id: 1, nickname: 'Fern', count: 4, image_url: null },
              { id: 2, nickname: 'Ivy', count: 1, image_url: null },
            ],
          }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Fern, 4 entries' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ivy, 1 entry' })).toBeInTheDocument()
  })

  it('counts new kinds in the total without listing them', () => {
    render(
      <MemoryRouter>
        <StatsRail
          summary={{
            entry_count: 7,
            plant_count: 0,
            kind_counts: { ...EMPTY_KIND_COUNTS, water: 2, rain: 4, note: 1 },
            top_plants: [],
            streak: { days: 0 },
          }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Water2'])
  })
})
