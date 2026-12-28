// Whether focus has nowhere to be (the page itself) or sits inside one of these
// places. Focus is only moved for someone who hasn't moved on by themselves.
export function isFocusLostOrIn(...places: (Element | null)[]): boolean {
  const focused = document.activeElement
  return focused === document.body || places.some((place) => place?.contains(focused))
}
