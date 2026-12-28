import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import MonthGrid from '../../../../src/components/journal/calendar/MonthGrid'
import { buildCalendarGrid } from '../../../../src/utils/journal/calendarGrid'

const TODAY = new Date(2026, 11, 16)

function renderMonth(overdueTodayCount: number) {
  return render(
    <MonthGrid
      weeks={buildCalendarGrid(TODAY, {}, { today: TODAY })}
      selectedKey={null}
      overdueTodayCount={overdueTodayCount}
      onOpenDay={vi.fn()}
      label="December 2026"
      isPlaceholderData={false}
    />,
  )
}

it('counts today’s overdue care in the xs deep-coral pill', () => {
  renderMonth(2)

  const pill = screen.getByText('2 overdue')
  expect(pill).toHaveClass('bg-coral-deep', 'text-paper', 'text-[9px]', 'leading-none')
})

it('draws no pill when nothing is overdue', () => {
  renderMonth(0)

  expect(screen.queryByText(/overdue/)).not.toBeInTheDocument()
})
