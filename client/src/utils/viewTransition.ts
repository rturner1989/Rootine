import { flushSync } from 'react-dom'

// One view taking another's place through the browser's own view transition: it
// keeps a picture of the old one to fade out, though only the new is on the page.
// The steps, and what the two views share, are in globals.css
// ("::view-transition"). A browser without it changes over at once.
export function crossOver(change: () => void) {
  if (!document.startViewTransition) {
    change()
    return
  }

  const { ready } = document.startViewTransition(() => flushSync(change))
  // Refused in a hidden tab, or when another begins: the change is still made.
  ready.catch(() => {})
}
