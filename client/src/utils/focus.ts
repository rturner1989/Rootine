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
  return isFocusLostOrIn(...places) || document.activeElement?.tagName === 'MAIN'
}
