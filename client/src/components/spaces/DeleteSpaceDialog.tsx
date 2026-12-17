import { useEffect, useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useDeleteSpace } from '../../hooks/useSpaces'
import type { Space } from '../../types/space'
import { pluralize } from '../../utils/pluralize'
import { formatSpaceName } from '../../utils/spaceIcons'
import TypedConfirmInput from '../form/TypedConfirmInput'
import ConfirmDialog from '../ui/ConfirmDialog'

export type DeleteSpaceDialogProps = {
  space: Space | null
  open: boolean
  onClose: () => void
  onDeleted?: (space: Space) => void
}

// Deleting a space takes every plant in it and their history, so a space
// with plants asks for its name the way an established plant does. The name
// to type is the one shown everywhere else, not the stored casing.
export default function DeleteSpaceDialog({ space, open, onClose, onDeleted }: DeleteSpaceDialogProps) {
  const toast = useToast()
  const deleteSpace = useDeleteSpace()
  const typedInputRef = useRef<HTMLInputElement>(null)

  const [typedName, setTypedName] = useState('')

  const displayName = space ? formatSpaceName(space.name) : ''
  const plantCount = space?.plants_count ?? 0
  const requiresTypedConfirm = plantCount > 0
  const typedMatches = !requiresTypedConfirm || typedName.trim() === displayName

  useEffect(() => {
    if (open) setTypedName('')
  }, [open])

  if (!space) return null

  const handleConfirm = async () => {
    if (!typedMatches) return
    try {
      await deleteSpace.mutateAsync(space.id)
      toast.success(`Deleted ${displayName}`)
      onDeleted?.(space)
    } catch (error) {
      toast.error(`Couldn't delete ${displayName}`)
      throw error
    }
  }

  const message = requiresTypedConfirm
    ? `“${displayName}” and its ${pluralize(plantCount, 'plant')} will be removed. This can't be undone.`
    : `“${displayName}” will be removed. This can't be undone.`

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={handleConfirm}
      title={`Delete ${displayName}?`}
      message={message}
      destructive
      confirmLabel="Delete"
      loadingLabel="Deleting…"
      loading={deleteSpace.isPending}
      confirmDisabled={!typedMatches}
      initialFocusRef={requiresTypedConfirm ? typedInputRef : undefined}
    >
      {requiresTypedConfirm && (
        <TypedConfirmInput
          ref={typedInputRef}
          label="Type the space's name to confirm"
          expected={displayName}
          value={typedName}
          onChange={setTypedName}
        />
      )}
    </ConfirmDialog>
  )
}
