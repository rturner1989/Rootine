import { type QueryClient, useMutation, useMutationState, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { queryKeys } from '../api/queryKeys'
import { useToast } from '../context/ToastContext'
import { NotFoundError } from '../errors/NotFoundError'
import type { CareType } from '../types/careLog'
import type { Plant } from '../types/plant'
import { invalidateAfterCare, saveCareLog, usePlants } from './usePlants'

const CARE_COPY: Record<CareType, { past: string; noun: string }> = {
  watering: { past: 'Watered', noun: 'watering' },
  feeding: { past: 'Fed', noun: 'feeding' },
}

const tileCareKey = (plantId: number) => ['tile-care', plantId]

type CareFeedback = {
  queryClient: QueryClient
  toast: ReturnType<typeof useToast>
  save: (careType: CareType) => Promise<unknown>
  failedToastRef: { current: number | null }
}

// Read from the cache at the moment of the press: a second one can land before
// the first has rendered.
function isSaving(queryClient: QueryClient, plant: Plant): boolean {
  return queryClient.isMutating({ mutationKey: tileCareKey(plant.id) }) > 0
}

function wasSavedSince(queryClient: QueryClient, plant: Plant, careType: CareType, since: number): boolean {
  const saves = queryClient.getMutationCache().findAll({ mutationKey: tileCareKey(plant.id), status: 'success' })
  return saves.some(({ state }) => state.variables === careType && Number(state.data) >= since)
}

// Module scope so Retry can call it again: the React Compiler skips a hook
// whose function refers to itself. An error toast stays up until it is
// dismissed, so its Retry may be pressed twice, or long after a press on the
// tile did the job.
async function logWithFeedback(feedback: CareFeedback, plant: Plant, careType: CareType): Promise<void> {
  const { queryClient, toast, save, failedToastRef } = feedback
  if (isSaving(queryClient, plant)) return

  if (failedToastRef.current !== null) {
    toast.dismiss(failedToastRef.current)
    failedToastRef.current = null
  }

  const { past, noun } = CARE_COPY[careType]
  try {
    await save(careType)
    toast.success(`${past} ${plant.nickname}`)
  } catch (error) {
    if (error instanceof NotFoundError) {
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all })
      toast.error(`${plant.nickname} has been deleted, so nothing was logged`)
      return
    }
    const failedAt = Date.now()
    const toastId = toast.error(`Couldn't log ${noun} for ${plant.nickname}`, {
      action: {
        label: 'Retry',
        onClick: () => {
          toast.dismiss(toastId)
          if (wasSavedSince(queryClient, plant, careType, failedAt)) return

          logWithFeedback(feedback, plant, careType)
        },
      },
    })
    failedToastRef.current = toastId
  }
}

// Care logged from a Home tile. A press lasts until the plants have refreshed,
// so a second one can't log it twice; if that refresh fails the care is still
// logged, so its button stays off until a list newer than the save arrives.
// Both are read from the mutation cache, not the tile: someone can open the
// plant and come back while the save is still on its way.
//
// networkMode  a paused mutation would be sent when the network returned, and
//              log the care on whatever day that was
// gcTime       a Retry has no time limit, and asks whether the care was saved
// mutateAsync  mutate's own callbacks are dropped when the tile unmounts, and
//              the refresh can move or remove it first
export function useTileCare(plant: Plant) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const failedToastRef = useRef<number | null>(null)
  const { dataUpdatedAt } = usePlants()

  const { mutateAsync: save } = useMutation({
    mutationKey: tileCareKey(plant.id),
    mutationFn: async (careType: CareType) => {
      await saveCareLog(plant.id, { care_type: careType })
      return Date.now()
    },
    networkMode: 'always',
    gcTime: Number.POSITIVE_INFINITY,
    onSuccess: () => invalidateAfterCare(queryClient),
  })

  const saves = useMutationState({
    filters: { mutationKey: tileCareKey(plant.id) },
    select: ({ state }) => ({
      status: state.status,
      careType: state.variables as CareType,
      savedAt: Number(state.data),
    }),
  })

  const loggingCare = saves.find(({ status }) => status === 'pending')?.careType ?? null

  function isOff(careType: CareType): boolean {
    if (loggingCare) return true
    return saves.some((entry) => entry.careType === careType && entry.savedAt > dataUpdatedAt)
  }

  async function logCare(careType: CareType): Promise<void> {
    if (isOff(careType)) return

    await logWithFeedback({ queryClient, toast, save, failedToastRef }, plant, careType)
  }

  return { logCare, isOff, loggingCare }
}
