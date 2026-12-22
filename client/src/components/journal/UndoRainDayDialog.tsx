import { useToast } from '../../context/ToastContext'
import { useUndoRainDay } from '../../hooks/useUndoRainDay'
import ConfirmDialog from '../ui/ConfirmDialog'

export type UndoRainDayDialogProps = {
  rainDayId: number | null
  onClose: (rainDayId: number | null) => void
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

  // The dialog can be closed while an undo runs, and opened for another day.
  // `onClose` names its day so the first reply can't close the second confirm.
  const isUndoingThisDay = undoRainDay.isPending && undoRainDay.variables === rainDayId

  return (
    <ConfirmDialog
      open={rainDayId != null}
      onClose={() => onClose(rainDayId)}
      onConfirm={handleConfirm}
      title="It didn't rain here?"
      message="This removes the rainy day and its waterings, and puts each plant's schedule back as it was."
      confirmLabel="Remove rainy day"
      loadingLabel="Removing…"
      loading={isUndoingThisDay}
      initialFocus="cancel"
    />
  )
}
