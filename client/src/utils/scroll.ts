import type { Direction } from './house/stepping'

// Part pixels at the end of a list, on a zoomed page, are not more to scroll.
const ROUNDING_PX = 1

function canMove(element: Element, direction: Direction): boolean {
  const { overflowY } = getComputedStyle(element)
  if (overflowY !== 'auto' && overflowY !== 'scroll') return false
  if (direction === -1) return element.scrollTop > 0

  return element.scrollTop + element.clientHeight < element.scrollHeight - ROUNDING_PX
}

// Whether a list between what an event landed on and `region` can still scroll that way.
export function canScrollWithin(event: Event, region: Element, direction: Direction): boolean {
  const path = event.composedPath()
  const inside = path.slice(0, Math.max(0, path.indexOf(region)))
  return inside.some((target) => target instanceof Element && canMove(target, direction))
}
