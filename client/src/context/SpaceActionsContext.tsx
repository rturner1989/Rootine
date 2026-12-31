import { createContext, type ReactNode } from 'react'
import DeleteSpaceDialog from '../components/spaces/DeleteSpaceDialog'
import SpaceFormDialog from '../components/spaces/SpaceFormDialog'
import { ValidationError } from '../errors/ValidationError'
import { useDialogTarget } from '../hooks/useDialogTarget'
import { useArchiveSpace, useSpaces, useUpdateSpace } from '../hooks/useSpaces'
import type { Space } from '../types/space'
import { attempt } from '../utils/attempt'
import { formatSpaceName } from '../utils/spaceIcons'
import { useToast } from './ToastContext'

export type SpaceActions = {
  editSpace: (space: Space) => void
  archiveSpace: (space: Space) => Promise<void>
  deleteSpace: (space: Space) => void
}

type SpaceDialog = { kind: 'edit-space' | 'delete-space'; space: Space }

const SpaceActionsContext = createContext<SpaceActions | null>(null)

export default SpaceActionsContext

export type SpaceActionsProviderProps = {
  listsArchived: boolean
  children: ReactNode
}

// What a room's menu can do to it, and the dialogs that takes, for every menu
// below. Where focus goes when a room leaves is each view's own rule.
// listsArchived: whether the screen lists archived spaces, for the archive
// toast to point at. The house offers them only once it has no rooms left; until
// the room level brings them here, Restore is otherwise on the Simple view.
//
// The dialog's and the mutation's functions are taken out by name: called on
// their objects, which change as a dialog opens, they would give the context a
// new value and re-render every menu.
export function SpaceActionsProvider({ listsArchived, children }: SpaceActionsProviderProps) {
  const { data: spaces } = useSpaces()
  const updateSpace = useUpdateSpace()
  const { mutateAsync: archive } = useArchiveSpace()
  const toast = useToast()
  const { dialog, open, close } = useDialogTarget<SpaceDialog>()

  // Awaited, not mutate's callbacks: those run only for the latest call, so
  // archiving a second room would drop what the server said about the first.
  async function archiveSpace(space: Space): Promise<void> {
    const displayName = formatSpaceName(space.name)
    const failure = await attempt(() => archive(space.id))
    if (failure) {
      const refusal = failure.error instanceof ValidationError ? failure.error.message : null
      toast.error(refusal ?? `Couldn't archive ${displayName}`)
      return
    }

    const whereItWent = listsArchived ? ' Restore it from Archived spaces.' : ''
    toast.success(`${displayName} archived`, { meta: `Its history is kept.${whereItWent}` })
  }

  const spaceActions: SpaceActions = {
    editSpace: (space) => open({ kind: 'edit-space', space }),
    archiveSpace,
    deleteSpace: (space) => open({ kind: 'delete-space', space }),
  }

  // Nothing until a room's dialog is first opened; after that the dialog keeps
  // its room through its closing animation.
  function renderDialogs() {
    if (!dialog) return null

    return (
      <>
        <SpaceFormDialog
          key={`edit-space-${dialog.key}`}
          open={dialog.kind === 'edit-space' && dialog.isOpen}
          onClose={close}
          onEdit={async (id, payload) => {
            await updateSpace.mutateAsync({ id, ...payload })
          }}
          space={dialog.space}
          existingNames={new Set(spaces?.map((space) => space.name))}
        />
        <DeleteSpaceDialog
          key={`delete-space-${dialog.key}`}
          space={dialog.space}
          open={dialog.kind === 'delete-space' && dialog.isOpen}
          onClose={close}
        />
      </>
    )
  }

  return (
    <SpaceActionsContext.Provider value={spaceActions}>
      {children}
      {renderDialogs()}
    </SpaceActionsContext.Provider>
  )
}
