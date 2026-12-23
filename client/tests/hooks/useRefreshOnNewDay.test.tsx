import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { useRefreshOnNewDay } from '../../src/hooks/useRefreshOnNewDay'

const clock = vi.hoisted(() => ({ today: '2026-09-10' }))

vi.mock('../../src/hooks/useToday', () => ({ useToday: () => clock.today }))
vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

function renderAcrossMidnight() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const { rerender } = renderHook(() => useRefreshOnNewDay(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  return { invalidate, rerender }
}

describe('useRefreshOnNewDay', () => {
  beforeEach(() => {
    clock.today = '2026-09-10'
    vi.mocked(request).mockReset()
  })

  it('asks for the profile first, then plants, the journal and milestones, once per day', async () => {
    let answerProfile: (value: unknown) => void = () => {}
    vi.mocked(request).mockReturnValue(new Promise((resolve) => (answerProfile = resolve)))
    const { invalidate, rerender } = renderAcrossMidnight()
    rerender()
    expect(request).not.toHaveBeenCalled()

    clock.today = '2026-09-11'
    rerender()
    rerender()
    expect(request).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledWith('/api/v1/profile', expect.anything())
    expect(invalidate).not.toHaveBeenCalled()

    await act(async () => answerProfile({}))
    expect(invalidate.mock.calls).toEqual([
      [{ queryKey: queryKeys.plants.all }],
      [{ queryKey: queryKeys.journal.all }],
      [{ queryKey: queryKeys.achievements.all }],
    ])
  })

  it('still refreshes the plants when the profile fails', async () => {
    vi.mocked(request).mockRejectedValue(new Error('offline'))
    const { invalidate, rerender } = renderAcrossMidnight()

    clock.today = '2026-09-11'
    rerender()

    await vi.waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.plants.all }))
  })
})
