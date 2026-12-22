import type { QueryClient } from '@tanstack/react-query'
import { queryKeys } from './queryKeys'

// Rain arriving and rain being undone change the same things: the journal, the
// bell and every watered plant's schedule. Vitality on the profile reads those
// schedules.
export function invalidateAfterRain(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
  queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
  queryClient.invalidateQueries({ queryKey: queryKeys.profile })
}
