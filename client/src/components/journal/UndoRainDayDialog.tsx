import { useToast } from '../../context/ToastContext'
import { useUndoRainDay } from '../../hooks/useUndoRainDay'
import ConfirmDialog from '../ui/ConfirmDialog'

export type UndoRainDayDialogProps = {
  rainDayId: number | null
  onClose: () => void
}

export default function UndoRainDayDialog({ rainDayId, onClose }: UndoRainDayDialogProps) {
  const toast = useToast()
  const undoRainDay = useUndoRainDay()

  async function handleConfirm() {
    if (rainDayId == null) return
    try {
      await undoRainDay.mutateAsync(rainDayId)
      toast.success('Rainy day removed', { meta: 'Its plants are back on their own schedule.' })
    } catch (error) {
      toast.error("Couldn't remove that rainy day")
      throw error
    }
  }

  // One dialog serves every rainy day, so it can't be reopened for another
  // while this undo is running: the first reply would close the second.
  function handleClose() {
    if (!undoRainDay.isPending) onClose()
  }

  return (
    <ConfirmDialog
      open={rainDayId != null}
      onClose={handleClose}
      onConfirm={handleConfirm}
      title="It didn't rain here?"
      message="This removes the rainy day and its waterings, and puts each plant's schedule back as it was."
      confirmLabel="Remove rainy day"
      loadingLabel="Removing…"
      loading={undoRainDay.isPending}
    />
  )
}
