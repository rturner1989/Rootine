import { useToast } from '../context/ToastContext'
import type { CareType } from '../types/careLog'
import type { Plant } from '../types/plant'
import { useLogCare } from './usePlants'

const CARE_COPY: Record<CareType, { past: string; noun: string; emoji: string }> = {
  watering: { past: 'Watered', noun: 'watering', emoji: '💧' },
  feeding: { past: 'Fed', noun: 'feeding', emoji: '🌱' },
}

type QuickCareDeps = {
  toast: ReturnType<typeof useToast>
  saveLog: (careType: CareType) => Promise<unknown>
}

// Module scope so Retry can call it again: the React Compiler skips a hook
// whose function refers to itself.
async function logWithFeedback({ toast, saveLog }: QuickCareDeps, plant: Plant, careType: CareType): Promise<boolean> {
  const { past, noun, emoji } = CARE_COPY[careType]
  const saved = await saveLog(careType).then(
    () => true,
    () => false,
  )

  if (saved) {
    toast.success(`${past} ${plant.nickname} ${emoji}`)
    return true
  }

  const toastId = toast.error(`Couldn't log ${noun} for ${plant.nickname}`, {
    action: {
      label: 'Retry',
      onClick: () => {
        toast.dismiss(toastId)
        logWithFeedback({ toast, saveLog }, plant, careType)
      },
    },
  })
  return false
}

// One-click care from Today: the surface closes at once, and the toast waits
// for the server so it never claims a log that didn't save. mutateAsync
// rather than mutate's per-call callbacks, because those are dropped when
// the caller unmounts, and the dashboard refetch can remove the row or tile
// that logged the care before the request settles.
export function useQuickCare(plant: Plant | null | undefined) {
  const toast = useToast()
  const logCare = useLogCare(plant?.id)

  return (careType: CareType): Promise<boolean> => {
    if (!plant) return Promise.resolve(false)

    return logWithFeedback({ toast, saveLog: (type) => logCare.mutateAsync({ care_type: type }) }, plant, careType)
  }
}
