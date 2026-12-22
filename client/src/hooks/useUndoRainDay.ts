import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { request } from '../api/client'
import { invalidateAfterRain } from '../api/rainDayCache'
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
    onSuccess: () => invalidateAfterRain(queryClient),
  })
}
