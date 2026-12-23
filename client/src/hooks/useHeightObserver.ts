import { useRef } from 'react'

// A ref callback that reports an element's height as it mounts, before paint,
// and again whenever it changes.
export function useHeightObserver(onHeight: (height: number) => void): (node: HTMLElement | null) => void {
  const observerRef = useRef<ResizeObserver | null>(null)

  return (node) => {
    observerRef.current?.disconnect()
    observerRef.current = null
    if (!node) return

    onHeight(node.offsetHeight)
    if (typeof ResizeObserver === 'undefined') return

    observerRef.current = new ResizeObserver(([entry]) => onHeight(entry.contentRect.height))
    observerRef.current.observe(node)
  }
}
