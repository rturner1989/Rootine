import { useContext } from 'react'
import SpaceActionsContext from '../context/SpaceActionsContext'

export function useSpaceActions() {
  const value = useContext(SpaceActionsContext)
  if (!value) {
    throw new Error('useSpaceActions must be used inside a <SpaceActionsProvider>')
  }
  return value
}
