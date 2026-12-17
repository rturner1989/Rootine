import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { getAccessToken } from '../../src/api/client'
import { writeProfile } from '../../src/api/profileCache'
import { queryKeys } from '../../src/api/queryKeys'
import type { User } from '../../src/types/user'

vi.mock('../../src/api/client', () => ({ getAccessToken: vi.fn<typeof getAccessToken>() }))

const PROFILE = { id: 1, email: 'test@example.com', name: 'Test' } as User

describe('writeProfile', () => {
  it('writes a profile while signed in', () => {
    vi.mocked(getAccessToken).mockReturnValue('token')
    const queryClient = new QueryClient()

    writeProfile(queryClient, PROFILE)

    expect(queryClient.getQueryData(queryKeys.profile)).toEqual(PROFILE)
  })

  it('drops a profile once signed out, so a late save cannot sign the user back in', () => {
    vi.mocked(getAccessToken).mockReturnValue(null)
    const queryClient = new QueryClient()

    writeProfile(queryClient, PROFILE)

    expect(queryClient.getQueryData(queryKeys.profile)).toBeUndefined()
  })

  it('always writes null, which is how logout clears the user', () => {
    vi.mocked(getAccessToken).mockReturnValue(null)
    const queryClient = new QueryClient()
    queryClient.setQueryData(queryKeys.profile, PROFILE)

    writeProfile(queryClient, null)

    expect(queryClient.getQueryData(queryKeys.profile)).toBeNull()
  })
})
