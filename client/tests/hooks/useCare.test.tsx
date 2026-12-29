import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { useCare } from '../../src/hooks/useCare'
import { plantRecord } from '../helpers/records'

type ToastAction = { label: string; onClick: () => void }

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn((_title: string, _options?: { action?: ToastAction }) => 1),
  dismiss: vi.fn(),
}))

vi.mock('../../src/context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const requestMock = vi.mocked(request)
const plant = plantRecord({ id: 4, nickname: 'Monty' })
const NARRATION = 'A long drink. A small, easy stretch.'

let queryClient: QueryClient

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

function careRequests() {
  return requestMock.mock.calls.filter(([path]) => String(path).endsWith('/care_logs'))
}

function sentBody(call: Parameters<typeof request>) {
  const options = call[2] as RequestInit
  return JSON.parse(String(options.body))
}

// The plants list answers at once; each care save answers as `saveCare` says.
function answerRequests(saveCare: () => Promise<unknown>) {
  requestMock.mockImplementation(async (path) => {
    if (String(path).endsWith('/care_logs')) return saveCare()
    return []
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } })
})

describe('useCare', () => {
  it('says when the care is logged, and sends the narration with it', async () => {
    answerRequests(async () => ({}))
    const { result } = renderHook(() => useCare(plant), { wrapper })
    const onLogged = vi.fn()

    await act(async () => {
      await result.current.logCare('watering', NARRATION, onLogged)
    })

    expect(onLogged).toHaveBeenCalledOnce()
    expect(careRequests()).toHaveLength(1)
    expect(careRequests()[0][0]).toBe('/api/v1/plants/4/care_logs')
    expect(sentBody(careRequests()[0])).toEqual({ care_log: { care_type: 'watering', narration: NARRATION } })
    expect(toast.success).toHaveBeenCalledWith('Watered Monty')
  })

  it('says so only after the toast’s Retry, when the save fails first, and sends the narration again', async () => {
    let fails = true
    answerRequests(async () => {
      if (fails) throw new Error('Network down')
      return {}
    })
    const { result } = renderHook(() => useCare(plant), { wrapper })

    const onLogged = vi.fn()
    await act(async () => {
      await result.current.logCare('feeding', NARRATION, onLogged)
    })

    expect(onLogged).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith("Couldn't log feeding for Monty", expect.anything())

    const retry = toast.error.mock.calls[0][1]?.action as ToastAction
    expect(retry.label).toBe('Retry')

    fails = false
    await act(async () => {
      retry.onClick()
    })

    await waitFor(() => expect(careRequests()).toHaveLength(2))
    expect(sentBody(careRequests()[1])).toEqual({ care_log: { care_type: 'feeding', narration: NARRATION } })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Fed Monty'))
    expect(onLogged).toHaveBeenCalledOnce()
  })

  it('sends nothing for a second press while the first is saving', async () => {
    let finishSave: (value: unknown) => void = () => {}
    answerRequests(
      () =>
        new Promise((resolve) => {
          finishSave = resolve
        }),
    )
    const { result } = renderHook(() => useCare(plant), { wrapper })

    const firstLogged = vi.fn()
    const secondLogged = vi.fn()
    let first: Promise<void> | undefined
    act(() => {
      first = result.current.logCare('watering', NARRATION, firstLogged)
    })
    await waitFor(() => expect(careRequests()).toHaveLength(1))

    await act(async () => {
      await result.current.logCare('watering', NARRATION, secondLogged)
    })

    expect(secondLogged).not.toHaveBeenCalled()
    expect(careRequests()).toHaveLength(1)

    await act(async () => {
      finishSave({})
      await first
    })
    expect(firstLogged).toHaveBeenCalledOnce()
  })
})
