function isMac(): boolean {
  return navigator.platform.startsWith('Mac')
}

// ⌘K on a Mac, Ctrl K elsewhere. Not both: Ctrl K on a Mac deletes to the end
// of the line in a text field.
export function isSearchShortcut(event: KeyboardEvent): boolean {
  if (event.key.toLowerCase() !== 'k' || event.shiftKey || event.altKey) return false
  return isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
}

export function searchShortcut(): { label: string; ariaKeyShortcuts: string } {
  return isMac() ? { label: '⌘K', ariaKeyShortcuts: 'Meta+K' } : { label: 'Ctrl K', ariaKeyShortcuts: 'Control+K' }
}
