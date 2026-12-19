import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardResponse } from '../../../../src/types/dashboard'

vi.mock('../../../../src/hooks/usePlants', () => ({
  useLogCare: () => ({ mutate: vi.fn() }),
}))

vi.mock('../../../../src/components/plants/ActionWheel', () => ({
  default: ({ open, primaryAction }: { open: boolean; primaryAction?: string }) =>
    open ? <p>wheel open, primary {primaryAction}</p> : null,
}))

vi.mock('../../../../src/context/ToastContext', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}))

import DayRituals from '../../../../src/components/today/week/DayRituals'

type DashboardTask = DashboardResponse['tasks'][number]

function buildTask(overrides: Partial<DashboardTask>): DashboardTask {
  return {
    id: 'plant-1-water',
    kind: 'water',
    plant_id: 1,
    plant_nickname: 'Monty',
    personality: 'dramatic',
    due_on: '2026-05-08',
    due_state: 'scheduled',
    due_label: 'Due Fri 8 May',
    target_date: '2026-05-08',
    ...overrides,
  }
}

describe('DayRituals', () => {
  it('marks a task coming due on a previewed day as upcoming, not due today', () => {
    render(<DayRituals tasks={[buildTask({})]} selectedDate="2026-05-08" isToday={false} />)

    expect(screen.getByText('Upcoming')).toBeInTheDocument()
    expect(screen.getByText('Due Fri 8 May')).toBeInTheDocument()
    expect(screen.queryByText('Due today')).not.toBeInTheDocument()
  })

  it('lists overdue first, then due today, then upcoming', () => {
    const tasks = [
      buildTask({ id: 'plant-3-water', plant_nickname: 'Later', due_state: 'scheduled' }),
      buildTask({ id: 'plant-2-water', plant_nickname: 'Now', due_state: 'due_today', due_label: 'Due today' }),
      buildTask({ id: 'plant-1-water', plant_nickname: 'Late', due_state: 'overdue', due_label: '2 days overdue' }),
    ]

    render(<DayRituals tasks={tasks} selectedDate="2026-05-08" isToday={false} />)

    const names = screen.getAllByText(/^Water /).map((row) => row.textContent)
    expect(names).toEqual(['Water Late', 'Water Now', 'Water Later'])
  })

  it("opens the action wheel with the row's care type as primary when a row is clicked", async () => {
    const user = userEvent.setup()
    render(<DayRituals tasks={[buildTask({ kind: 'feed', due_state: 'due_today' })]} selectedDate="2026-05-08" />)

    await user.click(screen.getByRole('button', { name: /Feed Monty/ }))

    expect(screen.getByText('wheel open, primary feed')).toBeInTheDocument()
  })

  it('opens the action wheel from the keyboard', async () => {
    const user = userEvent.setup()
    render(<DayRituals tasks={[buildTask({ due_state: 'due_today' })]} selectedDate="2026-05-08" />)

    await user.tab()
    expect(screen.getByRole('button', { name: /Water Monty/ })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(screen.getByText('wheel open, primary water')).toBeInTheDocument()
  })

  it('renders previewed days as plain rows, not buttons', () => {
    render(<DayRituals tasks={[buildTask({})]} selectedDate="2026-05-08" isToday={false} />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
