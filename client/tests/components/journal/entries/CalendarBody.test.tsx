import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CalendarBody, { type CalendarBodyProps } from '../../../../src/components/journal/entries/CalendarBody'

const NOW = new Date(2026, 11, 14)

function renderLoading(isWeek: boolean) {
  // CalendarBody reads only isLoading before its early return — a full
  // UseQueryResult fixture would be noise for this branch.
  const query = { isLoading: true, error: null, data: undefined } as unknown as CalendarBodyProps['query']
  return render(
    <CalendarBody
      query={query}
      isWeek={isWeek}
      cursor={NOW}
      filters={{ plantIds: [], kinds: [] }}
      today={NOW}
      selectedKey={null}
      onOpenDay={vi.fn()}
      periodLabel="December 2026"
      fill={false}
      onUndoRain={vi.fn()}
    />,
  )
}

describe('CalendarBody loading', () => {
  it.each([
    ['month', false],
    ['week', true],
  ])('shows %s placeholders in a busy region on first load', (_view, isWeek) => {
    renderLoading(isWeek)

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading your calendar…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})
