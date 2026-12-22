import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { queryKeys } from '../../src/api/queryKeys'
import { useRefreshOnNewDay } from '../../src/hooks/useRefreshOnNewDay'

const clock = vi.hoisted(() => ({ today: '2026-09-10' }))

vi.mock('../../src/hooks/useToday', () => ({ useToday: () => clock.today }))

describe('useRefreshOnNewDay', () => {
  it('refetches the dashboard and the journal once when the day turns, and not before', () => {
    const client = new QueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { rerender } = renderHook(() => useRefreshOnNewDay(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })
    rerender()
    expect(invalidate).not.toHaveBeenCalled()

    clock.today = '2026-09-11'
    rerender()
    rerender()

    expect(invalidate).toHaveBeenCalledTimes(2)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.journal.all })
  })
})
