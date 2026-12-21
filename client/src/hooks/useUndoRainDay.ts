import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { NotFoundError } from '../errors/NotFoundError'

// A 404 means the day is already gone (undone in another tab, or the first
// reply was lost). That is what was asked for, and a retry could never succeed.
async function deleteRainDay(rainDayId: number): Promise<void> {
  try {
    await request(`/api/v1/rain_days/${rainDayId}`, z.void(), { method: 'DELETE' })
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error
  }
}

export function useUndoRainDay() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteRainDay,
    onSuccess: () => {
      // The server takes back the rain's waterings and its bell note, and puts
      // each plant's schedule back. Vitality on the profile reads those
      // schedules.
      queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}
