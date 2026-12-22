import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { queryKeys } from '../../src/api/queryKeys'
import { invalidateAfterRain } from '../../src/api/rainDayCache'

it('marks a watered plant and its care history stale, and leaves species alone', () => {
  const queryClient = new QueryClient()
  const touched = [queryKeys.plants.detail(1), queryKeys.plants.careLogs(1, 'watering'), queryKeys.profile]
  for (const queryKey of [...touched, queryKeys.species.popular]) queryClient.setQueryData(queryKey, {})

  invalidateAfterRain(queryClient)

  for (const queryKey of touched) expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(queryKeys.species.popular)?.isInvalidated).toBe(false)
})
