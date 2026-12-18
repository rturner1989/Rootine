import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ServerError } from '../../src/errors/ServerError'
import { useQuickCare } from '../../src/hooks/useQuickCare'
import type { Plant } from '../../src/types/plant'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const { toastSuccess, toastError, toastDismiss } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn((_title: string, _options?: { action: { label: string; onClick: () => void } }) => 42),
  toastDismiss: vi.fn(),
}))

vi.mock('../../src/context/ToastContext', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError, dismiss: toastDismiss }),
}))

const mockedRequest = vi.mocked(request)

const PLANT = { id: 3, nickname: 'Monty' } as Plant

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useQuickCare', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('confirms only once the log has saved', async () => {
    let resolveLog: (value: unknown) => void = () => {}
    mockedRequest.mockReturnValueOnce(new Promise((resolve) => (resolveLog = resolve)))
    const { result } = renderHook(() => useQuickCare(PLANT), { wrapper })

    let saved: Promise<boolean> = Promise.resolve(false)
    act(() => {
      saved = result.current('watering')
    })
    expect(toastSuccess).not.toHaveBeenCalled()

    await act(async () => {
      resolveLog({})
      await saved
    })
    expect(toastSuccess).toHaveBeenCalledWith('Watered Monty 💧')
    expect(toastError).not.toHaveBeenCalled()
  })

  it('reports a failed log with a retry that logs again', async () => {
    mockedRequest.mockRejectedValueOnce(new ServerError())
    const { result } = renderHook(() => useQuickCare(PLANT), { wrapper })

    let saved = true
    await act(async () => {
      saved = await result.current('feeding')
    })

    expect(saved).toBe(false)
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith("Couldn't log feeding for Monty", {
      action: { label: 'Retry', onClick: expect.any(Function) },
    })

    mockedRequest.mockResolvedValueOnce({})
    const [, options] = toastError.mock.calls[0]
    await act(async () => {
      options?.action.onClick()
    })

    expect(toastDismiss).toHaveBeenCalledWith(42)
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/v1/plants/3/care_logs', expect.anything(), {
      method: 'POST',
      body: JSON.stringify({ care_log: { care_type: 'feeding' } }),
    })
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Fed Monty 🌱'))
  })
})
