import { type QueryClient, useMutation, useMutationState, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { queryKeys } from '../api/queryKeys'
import { useToast } from '../context/ToastContext'
import { NotFoundError } from '../errors/NotFoundError'
import type { CareType } from '../types/careLog'
import type { Plant } from '../types/plant'
import type { User } from '../types/user'
import { type CareLogWriteData, careKey, careMutation, invalidateAfterCare, usePlants } from './usePlants'

const CARE_COPY: Record<CareType, { past: string; noun: string }> = {
  watering: { past: 'Watered', noun: 'watering' },
  feeding: { past: 'Fed', noun: 'feeding' },
}

type CareFeedback = {
  queryClient: QueryClient
  toast: ReturnType<typeof useToast>
  save: (data: CareLogWriteData) => Promise<unknown>
  failedToastsRef: { current: Partial<Record<CareType, number>> }
}

// A log for an earlier day isn't the care a tile logs.
function isTodaysCare(variables: unknown, careType: CareType): boolean {
  const care = variables as CareLogWriteData
  return care.care_type === careType && !care.performed_on
}

// Read from the cache at the moment of the press: a second one can land before
// the first has rendered. Another care being saved doesn't count, or a Retry
// pressed meanwhile would do nothing.
function isSaving(queryClient: QueryClient, plant: Plant, careType: CareType): boolean {
  const saving = queryClient.isMutating({
    mutationKey: careKey(plant.id),
    predicate: ({ state }) => isTodaysCare(state.variables, careType),
  })
  return saving > 0
}

function wasSavedSince(queryClient: QueryClient, plant: Plant, careType: CareType, since: number): boolean {
  const saves = queryClient.getMutationCache().findAll({ mutationKey: careKey(plant.id), status: 'success' })
  return saves.some(({ state }) => isTodaysCare(state.variables, careType) && Number(state.data) >= since)
}

function signedInId(queryClient: QueryClient): number | undefined {
  return queryClient.getQueryData<User | null>(queryKeys.profile)?.id
}

// Module scope so Retry can call it again: the React Compiler skips a hook
// whose function refers to itself. An error toast stays up until it is
// dismissed, so its Retry may be pressed twice, or long after a press on the
// tile did the job.
async function logWithFeedback(
  feedback: CareFeedback,
  plant: Plant,
  careType: CareType,
  narration?: string,
  onLogged?: () => void,
): Promise<boolean> {
  const { queryClient, toast, save, failedToastsRef } = feedback
  if (isSaving(queryClient, plant, careType)) return false

  const failedToast = failedToastsRef.current[careType]
  if (failedToast !== undefined) {
    toast.dismiss(failedToast)
    delete failedToastsRef.current[careType]
  }

  const { past, noun } = CARE_COPY[careType]
  // A save can settle after its session has ended, and even be what ended it.
  // A toast then would show one account's plant, and its Retry, to the next.
  const pressedBy = signedInId(queryClient)
  const hasSessionEnded = () => signedInId(queryClient) !== pressedBy

  try {
    await save({ care_type: careType, narration })
    if (hasSessionEnded()) return false

    toast.success(`${past} ${plant.nickname}`)
    onLogged?.()
    return true
  } catch (error) {
    if (hasSessionEnded()) return false

    if (error instanceof NotFoundError) {
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all })
      toast.error(`${plant.nickname} has been deleted, so nothing was logged`)
      return false
    }
    const failedAt = Date.now()
    const toastId = toast.error(`Couldn't log ${noun} for ${plant.nickname}`, {
      action: {
        label: 'Retry',
        onClick: () => {
          toast.dismiss(toastId)
          if (wasSavedSince(queryClient, plant, careType, failedAt)) return

          logWithFeedback(feedback, plant, careType, narration, onLogged)
        },
      },
    })
    failedToastsRef.current[careType] = toastId
    return false
  }
}

// Care logged from a Home tile or the house's quick look. The narrator's
// reaction goes in the save itself, so a Retry from the toast sends it too.
// A press lasts until the plants have refreshed,
// so a second one can't log it twice; if that refresh fails the care is still
// logged, so its button stays off until a list newer than the save arrives.
// Both are read from the mutation cache, not the tile: someone can open the
// plant and come back while the save is still on its way.
//
// It calls mutateAsync because mutate's own callbacks are dropped when the tile
// unmounts, and the refresh can move or remove it first.
export function useCare(plant: Plant) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const failedToastsRef = useRef<Partial<Record<CareType, number>>>({})
  const { dataUpdatedAt } = usePlants()

  const { mutateAsync: save } = useMutation({
    ...careMutation(plant.id),
    onSuccess: () => invalidateAfterCare(queryClient),
  })

  // Idle is a mutation that exists but hasn't started: it has no variables yet.
  const saves = useMutationState({
    filters: { mutationKey: careKey(plant.id), predicate: ({ state }) => state.status !== 'idle' },
    select: ({ state }) => ({
      status: state.status,
      variables: state.variables,
      savedAt: Number(state.data),
    }),
  })

  const pending = saves.filter(({ status }) => status === 'pending')

  function isLogging(careType: CareType): boolean {
    return pending.some(({ variables }) => isTodaysCare(variables, careType))
  }

  function isOff(careType: CareType): boolean {
    if (pending.length > 0) return true
    return saves.some(({ variables, savedAt }) => isTodaysCare(variables, careType) && savedAt > dataUpdatedAt)
  }

  // Resolves true when the care was logged. onLogged runs then too, and again
  // after a Retry from the toast succeeds, so a caller can show the care done.
  async function logCare(careType: CareType, narration?: string, onLogged?: () => void): Promise<boolean> {
    if (isOff(careType)) return false

    return logWithFeedback({ queryClient, toast, save, failedToastsRef }, plant, careType, narration, onLogged)
  }

  return { logCare, isOff, isLogging }
}
