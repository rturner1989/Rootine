import { useContext } from 'react'
import VisitContext from '../context/VisitContext'

export function useVisit() {
  const value = useContext(VisitContext)
  if (!value) {
    throw new Error('useVisit must be used inside a <VisitProvider>')
  }
  return value
}
