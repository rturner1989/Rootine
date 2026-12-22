import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { queryKeys } from '../api/queryKeys'
import { useToday } from './useToday'

// The server dates the dashboard's tasks and the journal's overdue care to its
// own today, so both caches belong to yesterday once the day turns. Runs in the
// app layout: the turn has to be caught whichever page is open.
export function useRefreshOnNewDay(): void {
  const queryClient = useQueryClient()
  const today = useToday()
  const dayLoaded = useRef(today)

  useEffect(() => {
    if (dayLoaded.current === today) return

    dayLoaded.current = today
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
    queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
  }, [today, queryClient])
}
