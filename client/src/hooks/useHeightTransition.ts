import type { Transition } from 'motion/react'
import { useEffect, useState } from 'react'
import { DURATION, INSTANT, TRANSITION } from '../utils/motion'

// How a box follows its content's height: at once for as long as a dialog takes
// to open, counted from when the box mounts, and smoothly after that. Motion
// would start the first move from the box as drawn, and an opening card is drawn
// at 98%, so it would dip and grow back.
export function useHeightTransition(): Transition {
  const [isOpening, setIsOpening] = useState(true)

  useEffect(() => {
    const timerId = setTimeout(() => setIsOpening(false), DURATION.large * 1000)
    return () => clearTimeout(timerId)
  }, [])

  return isOpening ? INSTANT : TRANSITION.standard
}
