import { createContext, type ReactNode, useState } from 'react'
import type { HouseFailure } from '../utils/home/view'

// What the app remembers from one page to the next, and forgets on a reload.
//
//   hasJustArrived   signed in, registered or finished setup, and Home has not
//                    shown since
//   isHouseOpening   that arrival still has the shut house standing, or opening
//   houseFailure     why the house could not be drawn; it stands, so Home does
//                    not try again on every visit
//   isTryingHouse    someone has asked for it to be tried again, which Home does
//
// tryHouse does nothing unless a failure stands. failHouse and restoreHouse
// both end a try.
export type Visit = {
  hasJustArrived: boolean
  isHouseOpening: boolean
  houseFailure: HouseFailure | null
  isTryingHouse: boolean
  arrive: () => void
  spendArrival: () => void
  setHouseOpening: (isOpening: boolean) => void
  failHouse: (reason: HouseFailure) => void
  tryHouse: () => void
  restoreHouse: () => void
  forget: () => void
}

const VisitContext = createContext<Visit | null>(null)

export default VisitContext

type HouseTrouble = { failure: HouseFailure | null; isTrying: boolean }

const NO_TROUBLE: HouseTrouble = { failure: null, isTrying: false }

export function VisitProvider({ children }: { children: ReactNode }) {
  const [hasJustArrived, setHasJustArrived] = useState(false)
  const [isHouseOpening, setHouseOpening] = useState(false)
  const [trouble, setTrouble] = useState(NO_TROUBLE)

  const arrive = () => {
    setHasJustArrived(true)
    setHouseOpening(true)
  }
  const spendArrival = () => setHasJustArrived(false)
  const failHouse = (failure: HouseFailure) => setTrouble({ failure, isTrying: false })
  const tryHouse = () => setTrouble((current) => (current.failure ? { ...current, isTrying: true } : current))
  const restoreHouse = () => setTrouble(NO_TROUBLE)
  const forget = () => {
    setHasJustArrived(false)
    setHouseOpening(false)
    setTrouble(NO_TROUBLE)
  }

  const value = {
    hasJustArrived,
    isHouseOpening,
    houseFailure: trouble.failure,
    isTryingHouse: trouble.isTrying,
    arrive,
    spendArrival,
    setHouseOpening,
    failHouse,
    tryHouse,
    restoreHouse,
    forget,
  }

  return <VisitContext.Provider value={value}>{children}</VisitContext.Provider>
}
