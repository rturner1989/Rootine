import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import { queryKeys } from '../../../src/api/queryKeys'
import Milestones from '../../../src/components/home/Milestones'
import { ServerError } from '../../../src/errors/ServerError'
import type { Achievement } from '../../../src/types/achievement'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { timezone: 'UTC' } }) }))
vi.mock('../../../src/hooks/useToday', () => ({ useToday: () => '2026-12-23' }))

function achievement(id: number, overrides: Partial<Achievement> = {}): Achievement {
  return {
    id,
    kind: 'care_streak_7',
    label: `Milestone ${id}`,
    emoji: '🔥',
    earned_at: '2026-12-22T09:00:00Z',
    seen_at: null,
    metadata: {},
    plant_id: null,
    ...overrides,
  }
}

// Home keeps the picked medal; this stands in for it.
function PickingMilestones({ hasPlants, drawnPlants }: { hasPlants: boolean; drawnPlants?: Map<number, string> }) {
  const [pickedId, setPickedId] = useState<number | null>(null)
  return <Milestones hasPlants={hasPlants} pickedId={pickedId} onPick={setPickedId} drawnPlants={drawnPlants} />
}

function setup(hasPlants = true, loaded?: Achievement[], drawnPlants?: Map<number, string>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 120_000 } } })
  if (loaded) client.setQueryData(queryKeys.achievements.list, { achievements: loaded })
  render(
    <QueryClientProvider client={client}>
      <PickingMilestones hasPlants={hasPlants} drawnPlants={drawnPlants} />
    </QueryClientProvider>,
  )
  return client
}

function serve(achievements: Achievement[]) {
  vi.mocked(request).mockResolvedValue({ achievements })
}

describe('Milestones', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset()
  })

  it('shows the latest twelve and counts them all', async () => {
    serve(Array.from({ length: 13 }, (_, index) => achievement(20 - index)))
    setup()

    expect(await screen.findByText('13 earned')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(12)
    expect(screen.getByRole('button', { name: 'Milestone 20' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says what a chosen medal is for, when, and whose', async () => {
    serve([
      achievement(2),
      achievement(1, {
        kind: 'first_measurement',
        label: 'First measurement of Monty',
        earned_at: '2026-12-07T09:00:00Z',
        metadata: { plant_nickname: 'Monty' },
        plant_id: 3,
      }),
    ])
    setup()
    expect(await screen.findByText('Yesterday · for the whole house')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'First measurement of Monty' }))
    const line = screen.getByText('16 days ago · Monty')
    expect(line.closest('[aria-live="polite"]')).toHaveTextContent('First measurement of Monty')
  })

  it('on the house, points at the gold dot only for a medal whose plant is drawn', async () => {
    const monty = achievement(3, {
      kind: 'plant_anniversary',
      label: '30 days with Monty',
      earned_at: '2026-12-22T09:00:00Z',
      metadata: { plant_nickname: 'Monty' },
      plant_id: 3,
    })
    const fern = achievement(2, {
      kind: 'plant_anniversary',
      label: '30 days with Fern',
      earned_at: '2026-12-22T09:00:00Z',
      metadata: { plant_nickname: 'Fern' },
      plant_id: 4,
    })
    serve([monty, fern, achievement(1)])
    setup(true, undefined, new Map([[3, 'Monty']]))

    expect(await screen.findByText("Yesterday · look for the gold dot on Monty's pot")).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '30 days with Fern' }))
    expect(screen.getByText('Yesterday')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Milestone 1' }))
    expect(screen.getByText('Yesterday · for the whole house')).toBeInTheDocument()
  })

  it('has a glyph for a kind it does not know, and no emoji', async () => {
    serve([achievement(1, { kind: 'from_the_future' })])
    setup()

    const medal = await screen.findByRole('button', { name: 'Milestone 1' })
    expect(medal.querySelector('svg')).toHaveAttribute('data-icon', 'medal')
    expect(document.body).not.toHaveTextContent('🔥')
  })

  it.each([
    ['nothing earned', [], true],
    ['no plants', [achievement(1)], false],
  ])('is not there with %s', async (_case, achievements, hasPlants) => {
    serve(achievements)
    const client = setup(hasPlants)

    await waitFor(() => expect(client.getQueryState(queryKeys.achievements.list)?.status).toBe('success'))
    expect(screen.queryByText('Milestones')).not.toBeInTheDocument()
  })

  it('offers a retry when the list fails', async () => {
    vi.mocked(request).mockRejectedValueOnce(new ServerError(undefined, 500))
    setup()
    const retry = await screen.findByRole('button', { name: 'Try again' })

    serve([achievement(1)])
    await userEvent.click(retry)
    expect(await screen.findByText('1 earned')).toBeInTheDocument()
  })

  it('pops in only what was earned after it opened', async () => {
    // Home has the list before it draws the card.
    const client = setup(true, [achievement(5), achievement(4)])
    const opened = screen.getByRole('button', { name: 'Milestone 5' })
    expect(opened.closest('li')).not.toHaveClass('medal-earned')

    serve([achievement(6), achievement(5), achievement(3)])
    await client.invalidateQueries({ queryKey: queryKeys.achievements.list })

    const earned = await screen.findByRole('button', { name: 'Milestone 6' })
    expect(earned.closest('li')).toHaveClass('medal-earned')
    expect(earned.closest('li')?.style.transform).toMatch(/^scale/)
    expect(earned).toBe(screen.getAllByRole('button')[0])
    expect(screen.getByRole('button', { name: 'Milestone 3' }).closest('li')).not.toHaveClass('medal-earned')
  })
})
