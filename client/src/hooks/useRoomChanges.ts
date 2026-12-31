import { useEffect, useEffectEvent, useRef } from 'react'

export type RoomChange = { added: number[]; removed: number[] }

// Which rooms came or went since the last render, for dialogs that report
// nothing back (Add a space) and removals that took the focused control with
// them. The list before is kept in a ref and compared after the render, never
// during it. Null is "not known yet": the first known list is no change, and nor is
// one that stays the same.
export function useRoomChanges(roomIds: number[] | null, onChange: (change: RoomChange) => void): void {
  const previousRef = useRef<number[] | null>(null)
  const report = useEffectEvent(onChange)
  const idsKey = roomIds?.join(',') ?? null

  // biome-ignore lint/correctness/useExhaustiveDependencies: idsKey stands for roomIds by value, so a refetch with the same rooms changes nothing
  useEffect(() => {
    if (!roomIds) return

    const previous = previousRef.current
    previousRef.current = roomIds
    if (!previous) return

    const before = new Set(previous)
    const now = new Set(roomIds)
    const added = roomIds.filter((id) => !before.has(id))
    const removed = previous.filter((id) => !now.has(id))
    if (added.length > 0 || removed.length > 0) report({ added, removed })
  }, [idsKey])
}
