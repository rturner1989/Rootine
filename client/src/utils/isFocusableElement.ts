// `document.activeElement` is typed as a plain Element, which has no `focus`.
// HTMLElement and SVGElement both have one, through a mixin `instanceof` can't
// check, so this looks for the method itself.
export function isFocusableElement(node: Element): node is Element & { focus: () => void } {
  return typeof (node as { focus?: unknown }).focus === 'function'
}
