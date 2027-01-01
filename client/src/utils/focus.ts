// Whether focus has nowhere to be (the page itself) or sits inside one of these
// places. Focus is only moved for someone who hasn't moved on by themselves.
export function isFocusLostOrIn(...places: (Element | null)[]): boolean {
  const focused = document.activeElement
  return focused === document.body || places.some((place) => place?.contains(focused))
}

// The same, and also <main>, where a dialog sends focus when what opened it
// has gone. Only for a move the person is waiting on (after a dialog they used);
// <main> chosen by a click elsewhere is otherwise theirs to keep.
export function isFocusWaitingIn(...places: (Element | null)[]): boolean {
  return isFocusLostOrIn(...places) || isPage(document.activeElement)
}

// The page itself: where focus sits after a load or a click on the drawing
// (the body), and after a change of page (<main>).
export function isPage(target: EventTarget | null): boolean {
  return target === document.body || (target instanceof Element && target.tagName === 'MAIN')
}

// Whether a dialog is open, wherever it was portalled; no one component holds them all.
export function isDialogOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null
}

// The same, or a menu: anything above the page that has first call on Escape,
// and that a press elsewhere closes.
export function isOverlayOpen(): boolean {
  return isDialogOpen() || document.querySelector('[role="menu"], [role="dialog"]') !== null
}

// Where focus goes when what held it has gone and nothing nearer is left: a
// dialog whose opener was removed, a splash over the page. Every layout has
// one <main>, and it sits above anything that would hold a ref to it.
export function focusMain(): void {
  document.querySelector('main')?.focus()
}
