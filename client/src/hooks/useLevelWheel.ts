import { type RefObject, useEffect, useEffectEvent, useRef } from 'react'
import { isOverlayOpen } from '../utils/focus'
import { type Direction, type Gesture, readTurn } from '../utils/house/stepping'
import { canScrollWithin } from '../utils/scroll'

// What one line is in pixels, for a browser that counts the wheel in lines.
const LINE_PX = 16

function toPixels(event: WheelEvent, region: HTMLElement): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return LINE_PX
  return event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? region.clientHeight : 1
}

// The wheel over Home's house region, one call for each step it makes. By hand and
// not by onWheel, which can't stop the page taking the event. Every event that
// isn't a scroll is stopped from the gesture's first: once one has gone by, Chrome
// no longer lets the later ones be.
export function useLevelWheel(
  regionRef: RefObject<HTMLElement | null>,
  isHouse: boolean,
  onTurn: (direction: Direction) => void,
): void {
  const gestureRef = useRef<Gesture | null>(null)

  const handleWheel = useEffectEvent((event: WheelEvent, region: HTMLElement) => {
    if (isOverlayOpen()) return

    const direction: Direction = event.deltaY > 0 ? 1 : -1
    const pixels = toPixels(event, region)
    const { gesture, act } = readTurn(gestureRef.current, {
      at: event.timeStamp,
      deltaX: event.deltaX * pixels,
      deltaY: event.deltaY * pixels,
      isHeld: event.ctrlKey || event.metaKey,
      canScroll: canScrollWithin(event, region, direction),
    })
    gestureRef.current = gesture
    if (act === 'step' || act === 'swallow') event.preventDefault()
    if (act === 'step') onTurn(direction)
  })

  useEffect(() => {
    const region = regionRef.current
    if (!isHouse || !region) return

    const listener = (event: WheelEvent) => handleWheel(event, region)
    region.addEventListener('wheel', listener, { passive: false })
    return () => region.removeEventListener('wheel', listener)
  }, [isHouse, regionRef])
}
