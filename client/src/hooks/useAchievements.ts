import { useQuery } from '@tanstack/react-query'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { achievementsResponseSchema } from '../types/achievement'

// Every milestone earned, newest first.
export function useAchievements() {
  return useQuery({
    queryKey: queryKeys.achievements.list,
    queryFn: () => request('/api/v1/achievements', achievementsResponseSchema),
    select: ({ achievements }) => achievements,
  })
}
