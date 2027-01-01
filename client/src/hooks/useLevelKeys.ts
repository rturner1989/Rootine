import { type RefObject, useEffect, useEffectEvent } from 'react'
import { isOverlayOpen, isPage } from '../utils/focus'
import type { Direction } from '../utils/house/stepping'
import { canScrollWithin } from '../utils/scroll'

// isOpen: a plant or a room stands open, so there is a level to leave.
type Options = {
  isOpen: boolean
  onLeave: () => void
  onTurn: (direction: Direction) => void
}

const ARROWS: Partial<Record<string, Direction>> = { ArrowUp: -1, ArrowDown: 1 }

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]')
}

// Escape goes up one level from a plant or a room, and the arrow keys step as the
// wheel does, with focus anywhere in Home's house region or on the page itself,
// which is where it sits after a load or a click on the drawing; never from the top
// bar. Anything open above the page has the key first. That is asked on the way
// down, as a menu may have closed, and left the page, by the time the key comes
// back up. A held key acts once.
export function useLevelKeys(regionRef: RefObject<HTMLElement | null>, { isOpen, onLeave, onTurn }: Options): void {
  const handleKey = useEffectEvent((event: KeyboardEvent, wasCovered: boolean) => {
    const region = regionRef.current
    if (!region || event.defaultPrevented || wasCovered) return

    const isInRegion = event.target instanceof Node && region.contains(event.target)
    if (!isInRegion && !isPage(event.target)) return

    if (event.key === 'Escape') {
      if (!isOpen || event.repeat) return

      event.preventDefault()
      onLeave()
      return
    }

    const direction = ARROWS[event.key]
    const isHeld = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    if (!direction || isHeld || isTyping(event.target) || canScrollWithin(event, region, direction)) return

    event.preventDefault()
    if (!event.repeat) onTurn(direction)
  })

  useEffect(() => {
    let wasCovered = false
    const noteCover = () => {
      wasCovered = isOverlayOpen()
    }
    const handleKeyDown = (event: KeyboardEvent) => handleKey(event, wasCovered)
    document.addEventListener('keydown', noteCover, { capture: true })
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', noteCover, { capture: true })
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])
}
