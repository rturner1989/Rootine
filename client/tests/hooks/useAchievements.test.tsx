import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { useAchievements } from '../../src/hooks/useAchievements'
import { achievementsResponseSchema } from '../../src/types/achievement'
import unseen from '../fixtures/api/achievements-unseen.json'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

describe('useAchievements', () => {
  it('reads the whole list, under its own key', async () => {
    vi.mocked(request).mockResolvedValue(unseen)
    const client = new QueryClient()
    const { result } = renderHook(() => useAchievements(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })

    await waitFor(() => expect(result.current.data).toEqual(unseen.achievements))
    expect(request).toHaveBeenCalledWith('/api/v1/achievements', achievementsResponseSchema)
    expect(client.getQueryData(queryKeys.achievements.list)).toEqual(unseen)
    expect(client.getQueryData(queryKeys.achievements.unseen)).toBeUndefined()
  })
})
