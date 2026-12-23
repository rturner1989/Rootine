import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { queryKeys } from '../api/queryKeys'
import { profileQuery } from './useProfile'
import { useToday } from './useToday'

// The profile goes first: the day's first request is what moves the visit
// streak on the server and earns its milestones, so anything sent beside it
// could be answered too early. Fetched rather than invalidated, because on most pages nothing that
// is mounted would refetch it.
async function refreshForNewDay(queryClient: QueryClient) {
  await queryClient.fetchQuery({ ...profileQuery, staleTime: 0 }).catch(() => undefined)
  queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
  queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
  queryClient.invalidateQueries({ queryKey: queryKeys.achievements.all })
}

// The server counts a plant's days and the journal's overdue care from its own
// today, so both belong to yesterday once the day turns. Runs in the app
// layout: the turn has to be caught whichever page is open.
export function useRefreshOnNewDay(): void {
  const queryClient = useQueryClient()
  const today = useToday()
  const dayLoaded = useRef(today)

  useEffect(() => {
    if (dayLoaded.current === today) return

    dayLoaded.current = today
    refreshForNewDay(queryClient)
  }, [today, queryClient])
}
