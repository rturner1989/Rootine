import { useContext } from 'react'
import PlantActionsContext from '../context/PlantActionsContext'

export function usePlantActions() {
  const value = useContext(PlantActionsContext)
  if (!value) {
    throw new Error('usePlantActions must be used inside a <PlantActionsProvider>')
  }
  return value
}
