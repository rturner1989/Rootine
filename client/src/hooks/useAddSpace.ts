import { useContext } from 'react'
import AddSpaceContext from '../context/AddSpaceContext'

export function useAddSpace() {
  const value = useContext(AddSpaceContext)
  if (!value) {
    throw new Error('useAddSpace must be used inside an <AddSpaceProvider>')
  }
  return value
}
