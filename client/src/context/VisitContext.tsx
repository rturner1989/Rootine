import { createContext, type ReactNode, useState } from 'react'

// What the app remembers from one page to the next, and forgets on a reload.
//
//   hasJustArrived   signed in, registered or finished setup, and Home has not
//                    shown since
//   isHouseOpening   that arrival still has the shut house standing, or opening
export type Visit = {
  hasJustArrived: boolean
  isHouseOpening: boolean
  arrive: () => void
  spendArrival: () => void
  setHouseOpening: (isOpening: boolean) => void
  forget: () => void
}

const VisitContext = createContext<Visit | null>(null)

export default VisitContext

export function VisitProvider({ children }: { children: ReactNode }) {
  const [hasJustArrived, setHasJustArrived] = useState(false)
  const [isHouseOpening, setHouseOpening] = useState(false)

  const arrive = () => {
    setHasJustArrived(true)
    setHouseOpening(true)
  }
  const spendArrival = () => setHasJustArrived(false)
  const forget = () => {
    setHasJustArrived(false)
    setHouseOpening(false)
  }

  const value = { hasJustArrived, isHouseOpening, arrive, spendArrival, setHouseOpening, forget }

  return <VisitContext.Provider value={value}>{children}</VisitContext.Provider>
}
