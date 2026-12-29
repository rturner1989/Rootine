// For a callback ref: an element hands itself over as it mounts and is taken
// back as it unmounts, so the map always holds exactly what is on the page.
export function keepElement<Key>(elements: Map<Key, HTMLElement>, key: Key, element: HTMLElement | null): void {
  if (element) elements.set(key, element)
  else elements.delete(key)
}
