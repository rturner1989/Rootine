import { createContext, type ReactNode, useRef } from 'react'
import DeletePlantDialog from '../components/plants/DeletePlantDialog'
import EditPlantDialog from '../components/plants/EditPlantDialog'
import { useDialogTarget } from '../hooks/useDialogTarget'
import type { Plant } from '../types/plant'

export type MovedPlant = { plantId: number; fromSpaceId: number; toSpaceId: number }

type MoveListener = (moved: MovedPlant) => void

// listenForMoves gives back the function that stops listening.
export type PlantActions = {
  editPlant: (plant: Plant) => void
  deletePlant: (plant: Plant) => void
  listenForMoves: (listener: MoveListener) => () => void
}

type PlantDialog = { kind: 'edit-plant' | 'delete-plant'; plant: Plant }

const PlantActionsContext = createContext<PlantActions | null>(null)

export default PlantActionsContext

export type PlantActionsProviderProps = {
  children: ReactNode
}

// What a tile's menu can do to its plant, and the dialogs that takes, for every
// tile below. Where focus goes when a plant leaves its room is each view's own
// rule, so a view is told of a move as it is saved here. Comparing plants
// between renders would also find one made on the plant's page or another
// device, and move focus for someone who asked for nothing.
export function PlantActionsProvider({ children }: PlantActionsProviderProps) {
  const { dialog, open, close, wasDismissed } = useDialogTarget<PlantDialog>()
  const moveListeners = useRef(new Set<MoveListener>())

  function listenForMoves(listener: MoveListener): () => void {
    moveListeners.current.add(listener)
    return () => {
      moveListeners.current.delete(listener)
    }
  }

  function reportMove(from: Plant, saved: Plant): void {
    if (wasDismissed() || saved.space_id === from.space_id) return

    const moved = { plantId: saved.id, fromSpaceId: from.space_id, toSpaceId: saved.space_id }
    for (const listener of moveListeners.current) listener(moved)
  }

  const plantActions: PlantActions = {
    editPlant: (plant) => open({ kind: 'edit-plant', plant }),
    deletePlant: (plant) => open({ kind: 'delete-plant', plant }),
    listenForMoves,
  }

  // No dialogs until one is first opened; after that they keep their plant
  // through the closing animation. Drawn here, not by a render function: one
  // that reaches reportMove's ref stops the Compiler holding listenForMoves
  // still, and with it the context's value.
  return (
    <PlantActionsContext.Provider value={plantActions}>
      {children}
      {dialog && (
        <>
          <EditPlantDialog
            key={`edit-plant-${dialog.key}`}
            plant={dialog.plant}
            open={dialog.kind === 'edit-plant' && dialog.isOpen}
            onClose={close}
            onSaved={(saved) => reportMove(dialog.plant, saved)}
          />
          <DeletePlantDialog
            key={`delete-plant-${dialog.key}`}
            plant={dialog.plant}
            open={dialog.kind === 'delete-plant' && dialog.isOpen}
            onClose={close}
          />
        </>
      )}
    </PlantActionsContext.Provider>
  )
}
