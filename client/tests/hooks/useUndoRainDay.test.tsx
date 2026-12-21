import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { NotFoundError } from '../../src/errors/NotFoundError'
import { ServerError } from '../../src/errors/ServerError'
import { useUndoRainDay } from '../../src/hooks/useUndoRainDay'

vi.mock('../../src/api/client', () => ({ request: vi.fn().mockResolvedValue(undefined) }))

function renderUndo() {
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const { result } = renderHook(() => useUndoRainDay(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  })
  return { invalidate, result }
}

describe('useUndoRainDay', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset().mockResolvedValue(undefined)
  })

  it('counts a day that is already gone as undone, and refetches', async () => {
    vi.mocked(request).mockRejectedValue(new NotFoundError())
    const { invalidate, result } = renderUndo()

    await act(async () => {
      await result.current.mutateAsync(31)
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.journal.all })
  })

  it('still fails on any other error', async () => {
    vi.mocked(request).mockRejectedValue(new ServerError())
    const { invalidate, result } = renderUndo()

    await act(async () => {
      await expect(result.current.mutateAsync(31)).rejects.toBeInstanceOf(ServerError)
    })
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('deletes the rainy day once and refetches everything the rain touched', async () => {
    const { invalidate, result } = renderUndo()

    await act(async () => {
      await result.current.mutateAsync(31)
    })

    expect(vi.mocked(request).mock.calls).toEqual([['/api/v1/rain_days/31', expect.anything(), { method: 'DELETE' }]])
    for (const queryKey of [
      queryKeys.journal.all,
      queryKeys.plants.all,
      queryKeys.dashboard.all,
      queryKeys.notifications,
      queryKeys.profile,
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey })
    }
  })
})
