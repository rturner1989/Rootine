import { type RefObject, useEffect } from 'react'

// Every tab stop. A control with tabindex="-1" isn't one: Tab never reaches it.
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(', ')

// Trap Tab / Shift+Tab within `containerRef` while `active`, so keyboard
// focus can't leak to background DOM behind a modal surface (WCAG 2.4.3,
// WAI-ARIA APG modal pattern). Escape, initial focus, and focus restore
// are deliberately left to the caller — they differ per surface (Dialog
// restores to the previously-focused node; Popover to its anchor trigger).
export default function useFocusTrap(containerRef: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return

    function handleTab(event: KeyboardEvent) {
      if (event.key !== 'Tab') return

      const container = containerRef.current
      if (!container) return

      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      if (focusables.length === 0) {
        event.preventDefault()
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const focused = document.activeElement
      // Focus can sit on the container or on text a script focused, not only
      // on a control. Checked within this container alone: with two surfaces
      // open, the lower trap must not pull focus out of the upper one.
      const nothingBeforeFocused =
        focused != null &&
        container.contains(focused) &&
        !Array.from(focusables).some(
          (focusable) => focused.compareDocumentPosition(focusable) & Node.DOCUMENT_POSITION_PRECEDING,
        )

      if (event.shiftKey && nothingBeforeFocused) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && focused === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleTab)
    return () => document.removeEventListener('keydown', handleTab)
  }, [active, containerRef])
}
