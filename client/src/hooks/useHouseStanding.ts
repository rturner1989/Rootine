import { useEffect, useState } from 'react'
import { type HouseStanding, houseStanding } from '../utils/house/standing'
import { useAddPlant } from './useAddPlant'
import { useAddSpace } from './useAddSpace'
import { useVisit } from './useVisit'

// isRestoring: the archived spaces' dialog is open, which a first room can come
// back from as well.
type Options = { isHouse: boolean; hasFailed: boolean; roomCount: number | null; isRestoring: boolean }

// isArrival: the opening on its way is for someone who has just arrived, not for
// a first room. onOpened: the drawing has finished it.
type HouseStandingControl = { standing: HouseStanding; isArrival: boolean; onOpened: () => void }

// How the house is standing, and which opening it is owed (house doc §6.12).
// Home shows once its lists are in, which uses the arrival up whichever view it
// is on; the opening that came of it is kept here until it has been drawn.
export function useHouseStanding({ isHouse, hasFailed, roomCount, isRestoring }: Options): HouseStandingControl {
  const { hasJustArrived, spendArrival, setHouseOpening } = useVisit()
  const { isOpen: isAddSpaceOpen } = useAddSpace()
  const { isOpen: isAddPlantOpen } = useAddPlant()
  const [due, setDue] = useState<'arrival' | 'first-room' | null>(null)
  const [knownCount, setKnownCount] = useState(roomCount)

  if (roomCount !== null && roomCount !== knownCount) {
    setKnownCount(roomCount)
    if (isHouse && knownCount === 0) setDue('first-room')
  }
  const canOpen = isHouse && roomCount !== 0
  if (hasJustArrived && canOpen && due !== 'arrival') setDue('arrival')
  if (!canOpen && due !== null) setDue(null)

  const isArrival = due === 'arrival'
  const isHome = roomCount !== null
  useEffect(() => {
    if (isHome && hasJustArrived) spendArrival()
  }, [isHome, hasJustArrived, spendArrival])

  const isArrivalStanding = isArrival && !hasFailed
  useEffect(() => {
    setHouseOpening(isArrivalStanding)
    return () => setHouseOpening(false)
  }, [isArrivalStanding, setHouseOpening])

  const standing = houseStanding({
    hasFailed,
    roomCount,
    isOpeningDue: due !== null,
    isDialogOpen: isAddSpaceOpen || isAddPlantOpen || isRestoring,
  })

  return { standing, isArrival, onOpened: () => setDue(null) }
}
