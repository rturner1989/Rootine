import type { RefObject } from 'react'

// For a callback ref: an element hands itself over as it mounts and is taken
// back as it unmounts, so the map always holds exactly what is on the page.
export function keepElement<Key>(elements: Map<Key, HTMLElement>, key: Key, element: HTMLElement | null): void {
  if (element) elements.set(key, element)
  else elements.delete(key)
}

// The same for one place that is drawn twice while the old copy fades out: the
// copy leaving must not let go of the one that took over.
export function keepNewest<Kept extends Element>(ref: RefObject<Kept | null>, element: Kept | null) {
  ref.current = element
  return () => {
    if (ref.current === element) ref.current = null
  }
}
