import { useReducedMotionConfig } from 'motion/react'
import { useState } from 'react'
import type { Plant } from '../types/plant'
import { type DoneChip, finishedChips } from '../utils/home/nextFewDays'

// Chips whose care has just been done, held so their row can say so before
// they go. Each stays until `forget` is called for it. Compared during render,
// so a chip never blinks out for the frame an effect would take to put it back.
export function useDoneChips(plants: Plant[]) {
  const reduceMotion = useReducedMotionConfig() ?? false
  const [seen, setSeen] = useState(plants)
  const [doneChips, setDoneChips] = useState<DoneChip[]>([])

  if (seen !== plants) {
    setSeen(plants)
    const finished = reduceMotion ? [] : finishedChips(seen, plants)
    if (finished.length > 0) setDoneChips([...doneChips, ...finished])
  }

  function forget(doneChip: DoneChip) {
    setDoneChips((held) => held.filter((candidate) => candidate !== doneChip))
  }

  return { doneChips, forget }
}
