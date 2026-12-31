import { useIsPresent } from 'motion/react'
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react'
import { isFocusLostOrIn } from '../utils/focus'
import type { HomeShows } from '../utils/home/view'
import { crossOver } from '../utils/viewTransition'
import { useHomeView } from './useHomeView'
import { useVisit } from './useVisit'

// noticeRef: the line above the rooms, there while the Simple view stands in.
type Options = { noticeRef: RefObject<HTMLElement | null>; focusHeading: () => void }

// Which view Home has on screen, and where focus goes when one takes the
// other's place. What held focus goes with its view, so focus moves to the
// page's heading, or to the notice when the drawing was lost under someone. A
// try that works also takes it from whatever started the try, the menu's button
// included. Focus anywhere else is the person's own.
//
// A Home sliding out still reads the next page's address, which has no view, so
// it keeps the one it had.
export function useHomeSwitch({ noticeRef, focusHeading }: Options): HomeShows {
  const { view, standIn } = useHomeView()
  const { isTryingHouse } = useVisit()
  const isPresent = useIsPresent()
  const [shown, setShown] = useState<HomeShows>({ view, standIn })
  const isSwitching = isPresent && view !== shown.view
  if (isPresent && !isSwitching && standIn !== shown.standIn) setShown({ view, standIn })

  const showWanted = useEffectEvent(() => setShown({ view, standIn }))
  useEffect(() => {
    if (isSwitching) crossOver(() => showWanted())
  }, [isSwitching])

  const triedFromRef = useRef<Element | null>(null)
  useEffect(() => {
    if (!isTryingHouse) return

    const focused = document.activeElement
    triedFromRef.current = focused === document.body ? null : focused
  }, [isTryingHouse])

  const placeFocus = useEffectEvent(() => {
    const triedFrom = triedFromRef.current
    triedFromRef.current = null
    if (!isFocusLostOrIn(triedFrom)) return
    if (shown.standIn === 'lost') {
      noticeRef.current?.focus()
      return
    }

    focusHeading()
  })
  const placedViewRef = useRef(shown.view)
  useEffect(() => {
    if (placedViewRef.current === shown.view) return

    placedViewRef.current = shown.view
    placeFocus()
  }, [shown.view])

  return shown
}
