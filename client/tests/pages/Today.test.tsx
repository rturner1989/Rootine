import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import type * as WeekCardModule from '../../src/components/today/week/WeekCard'
import type * as UseDashboardModule from '../../src/hooks/useDashboard'
import Today from '../../src/pages/Today'
import dashboardFixture from '../fixtures/api/dashboard.json'

const clock = vi.hoisted(() => ({ today: '2026-09-10', dashboardLoaded: false }))

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { name: 'Rob Turner' } }) }))
vi.mock('../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ open: vi.fn() }) }))
vi.mock('../../src/hooks/useToday', () => ({ useToday: () => clock.today }))
vi.mock('../../src/hooks/useDashboard', async (importOriginal) => {
  const actual = await importOriginal<typeof UseDashboardModule>()
  return {
    useDashboard: (date?: string | null) => {
      const query = actual.useDashboard(date)
      return clock.dashboardLoaded ? { data: dashboardFixture, isPending: false, error: null, refetch: vi.fn() } : query
    },
  }
})
vi.mock('../../src/components/today/week/WeekCard', (): typeof WeekCardModule => ({
  default: ({ selectedDate, isToday }) => <p>{`${selectedDate} ${isToday ? 'today' : 'preview'}`}</p>,
}))
vi.mock('../../src/components/today/WeatherWidget', () => ({ default: () => null }))
vi.mock('../../src/components/today/Highlights', () => ({ default: () => null }))
vi.mock('../../src/components/today/PlantsRow', () => ({ default: () => null }))
vi.mock('../../src/components/today/StartJungleDialog', () => ({ default: () => null }))

function renderToday(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Today loading', () => {
  afterEach(() => onlineManager.setOnline(true))

  it('keeps the greeting and shows the page placeholders in a busy region on first load', () => {
    clock.dashboardLoaded = false
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    renderToday()

    // The header streak ring announces its own load too; the page's status is the one under test.
    const statuses = screen.getAllByRole('status').map((element) => element.textContent)
    expect(statuses).toContain('Loading your plants…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Rob')
  })

  // Offline, TanStack pauses the query: still pending, but not fetching and with no error.
  it('keeps the placeholders when the first load is paused offline, never the empty state', () => {
    clock.dashboardLoaded = false
    vi.mocked(request).mockClear()
    onlineManager.setOnline(false)
    renderToday()

    expect(request).not.toHaveBeenCalled()
    expect(screen.queryByText('Get started')).toBeNull()
    expect(screen.getByText('Loading your plants…')).toBeInTheDocument()
  })
})

describe('Today past midnight', () => {
  it("moves the selection to the new day and refetches today's dashboard", () => {
    clock.dashboardLoaded = true
    clock.today = '2026-09-10'
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { rerender } = renderToday(client)
    expect(screen.getByText('2026-09-10 today')).toBeInTheDocument()
    expect(invalidate).not.toHaveBeenCalled()

    clock.today = '2026-09-11'
    act(() => {
      rerender(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <Today />
          </MemoryRouter>
        </QueryClientProvider>,
      )
    })

    expect(screen.getByText('2026-09-11 today')).toBeInTheDocument()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.all })
  })
})
