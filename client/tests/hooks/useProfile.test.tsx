import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccessToken, request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { useUpdateProfile } from '../../src/hooks/useProfile'
import type { User } from '../../src/types/user'

vi.mock('../../src/api/client', () => ({
  request: vi.fn<typeof request>(),
  getAccessToken: vi.fn<typeof getAccessToken>(),
}))

const SAVED_PROFILE = {
  id: 1,
  email: 'test@example.com',
  name: 'Renamed',
  timezone: 'UTC',
  onboarded: true,
  onboarding_intent: null,
  onboarding_step_reached: 0,
  avatar_url: null,
  latitude: null,
  longitude: null,
  location_label: 'Greenwich (default)',
  location_is_default: true,
  notify_care_reminders: true,
  notify_achievements: true,
  joined_on: '2026-01-15',
  home_view: 'house',
  pinned_entry_kinds: [],
} as User

function renderUpdateProfile() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const { result } = renderHook(() => useUpdateProfile(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  })
  return { result, queryClient }
}

describe('useUpdateProfile writeback', () => {
  beforeEach(() => {
    vi.mocked(request).mockResolvedValue(SAVED_PROFILE)
  })

  it('patches the profile cache with the saved record while signed in', async () => {
    vi.mocked(getAccessToken).mockReturnValue('token')
    const { result, queryClient } = renderUpdateProfile()

    await act(async () => {
      await result.current.mutateAsync({ name: 'Renamed' })
    })

    expect(queryClient.getQueryData(queryKeys.profile)).toEqual(SAVED_PROFILE)
  })

  // The save can outlive the session: logout while it was in flight must not
  // let its response sign the user back in.
  it('drops the saved record when the session ended before it landed', async () => {
    vi.mocked(getAccessToken).mockReturnValue(null)
    const { result, queryClient } = renderUpdateProfile()

    await act(async () => {
      await result.current.mutateAsync({ name: 'Renamed' })
    })

    expect(queryClient.getQueryData(queryKeys.profile)).toBeUndefined()
  })
})

describe('useUpdateProfile weather invalidation', () => {
  beforeEach(() => {
    vi.mocked(request).mockResolvedValue(SAVED_PROFILE)
    vi.mocked(getAccessToken).mockReturnValue('token')
  })

  it('refetches the forecast when the location changes', async () => {
    const { result, queryClient } = renderUpdateProfile()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await act(async () => {
      await result.current.mutateAsync({ latitude: null, longitude: null, location_label: null })
    })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.weather })
  })

  it('leaves the forecast alone for other profile writes', async () => {
    const { result, queryClient } = renderUpdateProfile()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await act(async () => {
      await result.current.mutateAsync({ name: 'Renamed' })
    })

    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: queryKeys.weather })
  })
})
