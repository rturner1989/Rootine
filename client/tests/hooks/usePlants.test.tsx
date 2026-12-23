import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { act, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import {
  useCareLogs,
  useCreatePlant,
  useDeletePlant,
  useLogCare,
  usePlant,
  useUpdatePlant,
} from '../../src/hooks/usePlants'

// These mutation hooks only read `request` — the resolved payload is
// unused by this suite, which only asserts on invalidateQueries calls.
vi.mock('../../src/api/client', () => ({
  request: vi.fn().mockResolvedValue({}),
}))

let queryClient: QueryClient

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
})

// The Me page's stats (care-log count, streak, vitality, plant count)
// live on the ['profile'] cache, which is stale unless the mutations that
// change those aggregates invalidate it — the bug being: water a plant,
// go to Me, stats unchanged until reload.
function invalidatesProfile<Args extends unknown[], Variables>(
  useHook: (...args: Args) => { mutateAsync: (variables: Variables) => Promise<unknown> },
  callArgs: Args,
  mutateArg: Variables,
) {
  return async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useHook(...callArgs), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(mutateArg)
    })

    await waitFor(() => expect(spy).toHaveBeenCalledWith(expect.objectContaining({ queryKey: queryKeys.profile })))
  }
}

describe('plant mutations invalidate the profile stats', () => {
  it(
    'useLogCare — watering moves streak, count and vitality',
    invalidatesProfile(useLogCare, [1], { care_type: 'watering' }),
  )
  it(
    'useCreatePlant — a new plant moves the count',
    invalidatesProfile(useCreatePlant, [], { nickname: 'Fern', space_id: 1 }),
  )
  it('useDeletePlant — removal moves the count', invalidatesProfile(useDeletePlant, [], 1))
  it('useUpdatePlant — rescheduling moves vitality', invalidatesProfile(useUpdatePlant, [], { id: 1, space_id: 2 }))
})

it('useLogCare settles on the save, not on the lists that refresh after it', async () => {
  vi.spyOn(queryClient, 'invalidateQueries').mockReturnValue(new Promise(() => {}))
  const { result } = renderHook(() => useLogCare(1), { wrapper })

  await act(async () => {
    await result.current.mutateAsync({ care_type: 'watering' })
  })

  await waitFor(() => expect(result.current.isSuccess).toBe(true))
})

// The server marks a plant's care-due notification read whenever its care
// anchor moves — through a care log, or through Edit Plant. Neither
// resolution is broadcast, so the bell keeps its stale "N days overdue" row
// until these mutations invalidate the cache.
function invalidatesNotifications<Args extends unknown[], Variables>(
  useHook: (...args: Args) => { mutateAsync: (variables: Variables) => Promise<unknown> },
  callArgs: Args,
  mutateArg: Variables,
) {
  return async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useHook(...callArgs), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(mutateArg)
    })

    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ queryKey: queryKeys.notifications })),
    )
  }
}

describe('clearing a care-due notification refreshes the bell', () => {
  it(
    'useLogCare — watering resolves the notification',
    invalidatesNotifications(useLogCare, [1], { care_type: 'watering' }),
  )
  it(
    'useUpdatePlant — moving the care anchor resolves it too',
    invalidatesNotifications(useUpdatePlant, [], { id: 1, space_id: 2, last_watered_at: '2026-09-11' }),
  )
})

// The server destroys a deleted plant's notifications, journal entries and
// photos with it; without these invalidations the bell, the journal and the
// photos grid keep rendering rows that point at a plant that no longer exists.
describe('deleting a plant leaves nothing stale on screen', () => {
  it.each([
    ['the notifications drawer', ['notifications']],
    ['the journal', ['journal']],
    ['the photos grid', ['photos']],
    ["Home's milestones", ['achievements', 'list']],
  ])('useDeletePlant refreshes %s', async (_surface, queryKey) => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDeletePlant(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(1)
    })

    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ queryKey }))
  })
})

// Journal entries and photos both carry the plant's nickname.
describe('renaming a plant leaves no old name on screen', () => {
  it.each([
    ['the journal', queryKeys.journal.all],
    ['the photos grid', queryKeys.photos.all],
  ])('useUpdatePlant refreshes %s', async (_surface, queryKey) => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useUpdatePlant(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync({ id: 1, space_id: 2, nickname: 'Fergus' })
    })

    expect(spy).toHaveBeenCalledWith({ queryKey })
  })
})

// The detail page is still mounted while its delete settles, and re-renders
// (the success toast) before it navigates away. Neither invalidating nor
// removing its queries may refetch the deleted plant or its care logs.
describe('deleting a plant leaves its own queries alone', () => {
  it('never refetches the deleted plant or its care logs, even when the page re-renders', async () => {
    const { result, rerender } = renderHook(
      () => ({ plant: usePlant(1), careLogs: useCareLogs(1), deletePlant: useDeletePlant() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.plant.isSuccess).toBe(true))
    await waitFor(() => expect(result.current.careLogs.isSuccess).toBe(true))
    vi.mocked(request).mockClear()

    await act(async () => {
      await result.current.deletePlant.mutateAsync(1)
    })
    rerender()
    await act(async () => {})

    const paths = vi.mocked(request).mock.calls.map(([path]) => path)
    expect(paths).toEqual(['/api/v1/plants/1'])
  })

  it('drops the deleted plant from the cache when nothing is watching it', async () => {
    queryClient.setQueryData(queryKeys.plants.detail(1), {})
    queryClient.setQueryData(queryKeys.plants.careLogs(1), [])
    const { result } = renderHook(() => useDeletePlant(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(1)
    })

    expect(queryClient.getQueryData(queryKeys.plants.detail(1))).toBeUndefined()
    expect(queryClient.getQueryData(queryKeys.plants.careLogs(1))).toBeUndefined()
  })
})

// House's per-room plant counts live under ['spaces'], so a plant moved
// between rooms leaves both counts stale until that cache is invalidated.
describe('moving a plant refreshes the room counts', () => {
  it('useUpdatePlant — invalidates the spaces cache', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useUpdatePlant(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync({ id: 1, space_id: 2 })
    })

    await waitFor(() => expect(spy).toHaveBeenCalledWith(expect.objectContaining({ queryKey: queryKeys.spaces.all })))
  })
})
