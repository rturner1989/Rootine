import { type RefObject, useEffect, useEffectEvent } from 'react'
import { isOverlayOpen, isPage } from '../utils/focus'

// Escape goes up one level from a plant or a room, with focus anywhere in
// Home's house region or on the page itself, which is where it sits after a load
// or a click on the drawing; never from the top bar. Anything open above the page
// has the key first. That is asked on the way down, as a menu may have closed,
// and left the page, by the time the key comes back up.
export function useLevelEscape(regionRef: RefObject<HTMLElement | null>, isOpen: boolean, onLeave: () => void): void {
  const leave = useEffectEvent((event: KeyboardEvent, wasCovered: boolean) => {
    if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || wasCovered) return

    const isInRegion = event.target instanceof Node && Boolean(regionRef.current?.contains(event.target))
    if (!isInRegion && !isPage(event.target)) return

    event.preventDefault()
    onLeave()
  })

  useEffect(() => {
    if (!isOpen) return

    let wasCovered = false
    const noteCover = () => {
      wasCovered = isOverlayOpen()
    }
    const handleKeyDown = (event: KeyboardEvent) => leave(event, wasCovered)
    document.addEventListener('keydown', noteCover, { capture: true })
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', noteCover, { capture: true })
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])
}
