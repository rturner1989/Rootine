import { useEffect, useEffectEvent, useRef } from 'react'
import { useAddSpace } from './useAddSpace'
import { useRoomChanges } from './useRoomChanges'

type Options = {
  isRoomOpen: boolean
  roomIds: number[] | null
  onAdded: (roomId: number) => void
}

// A room added while another stands open is opened once Add a space has closed.
// One that came any other way (restored, or added on another device) is not.
export function useAddedRoom({ isRoomOpen, roomIds, onAdded }: Options): void {
  const { isOpen: isAdding } = useAddSpace()
  const addedRef = useRef<number | null>(null)

  useRoomChanges(roomIds, ({ added }) => {
    const [newest] = added.slice(-1)
    if (isAdding && newest !== undefined) addedRef.current = newest
  })

  const openAdded = useEffectEvent(() => {
    const roomId = addedRef.current
    addedRef.current = null
    if (roomId !== null && isRoomOpen && roomIds?.includes(roomId)) onAdded(roomId)
  })
  useEffect(() => {
    if (!isAdding) openAdded()
  }, [isAdding])
}
