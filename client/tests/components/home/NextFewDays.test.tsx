import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MotionConfig } from 'motion/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import NextFewDays, { type NextFewDaysProps } from '../../../src/components/home/NextFewDays'
import type { Plant } from '../../../src/types/plant'
import { plantRecord } from '../../helpers/records'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../../src/hooks/useToday', () => ({ useToday: () => '2026-12-23' }))

function due(id: number, nickname: string, overrides: Partial<Plant> = {}): Plant {
  return plantRecord({ id, nickname, care_due: ['water'], days_until_water: 0, ...overrides })
}

function setup(
  plants: Plant[],
  reducedMotion: 'always' | 'never' = 'never',
  handlers: Pick<NextFewDaysProps, 'onOpen' | 'onMore'> = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 120_000 } } })
  const ui = (shown: Plant[]) => (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion={reducedMotion}>
        <MemoryRouter>
          <NextFewDays plants={shown} {...handlers} />
        </MemoryRouter>
      </MotionConfig>
    </QueryClientProvider>
  )
  const { rerender } = render(ui(plants))
  return { show: (next: Plant[]) => rerender(ui(next)) }
}

describe('NextFewDays', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset().mockResolvedValue(plantRecord())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('says so when nothing is due', () => {
    setup([plantRecord({ days_until_water: 9 })])
    expect(screen.getByText('Nothing due this week.')).toBeInTheDocument()
    expect(screen.queryByText(/with care/)).not.toBeInTheDocument()
  })

  it('links each chip to its plant, named with the care and how late it is', () => {
    setup([
      due(1, 'Monty', { care_due: ['water', 'feed'], days_until_water: -2, days_until_feed: -1 }),
      plantRecord({ id: 2, nickname: 'Fern', left_to_rain: true, days_until_water: -1 }),
    ])

    const monty = screen.getByRole('link', { name: 'Monty: water and feed, 2 days overdue' })
    expect(monty).toHaveAttribute('href', '/plants/1')
    expect(monty).toHaveClass('plant-chip-late')
    expect(screen.getByRole('link', { name: 'Fern: left to the rain' })).not.toHaveClass('plant-chip-late')
    expect(screen.getByText('1 day with care')).toBeInTheDocument()
  })

  it('shows five in every row, as many as a room on the house draws, and the rest as text', () => {
    const today = Array.from({ length: 7 }, (_, index) => due(index + 1, `Today ${index + 1}`))
    const overdue = Array.from({ length: 6 }, (_, index) =>
      due(index + 20, `Late ${index + 1}`, { days_until_water: -1 }),
    )
    setup([...today, ...overdue])

    expect(screen.getAllByRole('link', { name: /^Today/ })).toHaveLength(5)
    expect(screen.getAllByRole('link', { name: /^Late/ })).toHaveLength(5)
    expect(screen.getByText('+2 more').closest('a, button, [tabindex]')).toBeNull()
    expect(screen.getByText('+1 more')).toBeInTheDocument()
  })

  it('marks a plant just cared for as done for a moment, then lets it go', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const monty = due(1, 'Monty', { days_until_water: -1 })
    const { show } = setup([monty])

    show([{ ...monty, care_due: [], days_until_water: 7, last_watered_at: '2026-12-23T09:00:00Z' }])
    expect(screen.getByText('done')).toBeInTheDocument()
    expect(screen.getByText('Overdue')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(600))
    expect(screen.getByText('done')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(60))
    await waitFor(() => expect(screen.queryByText('Monty')).not.toBeInTheDocument())
    expect(screen.getByText('Nothing due this week.')).toBeInTheDocument()
  })

  it.each([
    ['a deleted plant', 'never' as const, []],
    [
      'a plant cared for under reduced motion',
      'always' as const,
      [due(1, 'Monty', { care_due: [], days_until_water: 7, last_watered_at: '2026-12-23T09:00:00Z' })],
    ],
  ])('never marks %s as done', (_case, reducedMotion, after) => {
    const { show } = setup([due(1, 'Monty')], reducedMotion)
    show(after)
    expect(screen.queryByText('done')).not.toBeInTheDocument()
  })

  it('keeps the chip, unmarked, while the other care is still due', () => {
    const monty = due(1, 'Monty', { care_due: ['water', 'feed'], days_until_feed: 0 })
    const { show } = setup([monty])

    show([{ ...monty, care_due: ['feed'], days_until_water: 7, last_watered_at: '2026-12-23T09:00:00Z' }])
    expect(screen.getByRole('link', { name: 'Monty: feed' })).toBeInTheDocument()
    expect(screen.queryByText('done')).not.toBeInTheDocument()
  })

  it('asks for a plant once when its chip is pointed at', async () => {
    setup([due(1, 'Monty')])
    const today = screen.getByText('Today').parentElement as HTMLElement
    const chip = within(today).getByRole('link')

    await userEvent.hover(chip)
    await userEvent.unhover(chip)
    await userEvent.hover(chip)
    expect(request).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledWith('/api/v1/plants/1', expect.anything())
  })

  describe('on the house', () => {
    function crowded() {
      const today = Array.from({ length: 7 }, (_, index) => due(index + 1, `Today ${index + 1}`))
      const overdue = Array.from({ length: 6 }, (_, index) =>
        due(index + 20, `Late ${index + 1}`, { days_until_water: -1 }),
      )
      return [...today, ...overdue]
    }

    it("brings a chip's plant forward instead of linking to its page", async () => {
      const onOpen = vi.fn()
      setup([due(1, 'Monty')], 'never', { onOpen })

      expect(screen.queryByRole('link')).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Monty: water' }))
      expect(onOpen).toHaveBeenCalledWith(1)
    })

    it('opens the rest of a row from its "+n more"', async () => {
      const onMore = vi.fn()
      setup(crowded(), 'never', { onOpen: vi.fn(), onMore })

      await userEvent.click(screen.getByRole('button', { name: 'Show the 2 more for today' }))
      expect(onMore).toHaveBeenCalledWith(0)
      await userEvent.click(screen.getByRole('button', { name: 'Show the 1 more for overdue' }))
      expect(onMore).toHaveBeenLastCalledWith('overdue')
      expect(screen.getByRole('button', { name: 'Show the 2 more for today' })).toHaveTextContent('+2 more')
    })

    it('keeps chips as links and "+n more" as text on the Simple view', () => {
      setup(crowded())

      expect(screen.queryByRole('button')).not.toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: /^Today/ })).toHaveLength(5)
      expect(screen.getByText('+2 more').closest('a, button')).toBeNull()
    })
  })
})
