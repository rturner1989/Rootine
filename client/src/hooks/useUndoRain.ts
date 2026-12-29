import { useContext } from 'react'
import UndoRainContext from '../context/UndoRainContext'

export function useUndoRain() {
  const value = useContext(UndoRainContext)
  if (!value) {
    throw new Error('useUndoRain must be used inside an <UndoRainProvider>')
  }
  return value
}
