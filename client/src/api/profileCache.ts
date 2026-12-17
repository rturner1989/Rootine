import type { QueryClient } from '@tanstack/react-query'
import type { User } from '../types/user'
import { getAccessToken } from './client'
import { queryKeys } from './queryKeys'

// The one way to put a profile in the cache. A profile only lands while
// signed in: a save still in flight at logout would otherwise write the user
// back over the cleared cache, signed in with no access token. Null (logout)
// always goes through.
export function writeProfile(queryClient: QueryClient, profile: User | null): void {
  if (profile && !getAccessToken()) return

  queryClient.setQueryData(queryKeys.profile, profile)
}
