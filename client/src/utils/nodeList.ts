import { Children, type ReactNode } from 'react'

// Children.toArray keys each element, so a caller can render the list
// directly without React's missing-key warning (a lone action included).
export function nodeList(nodes: ReactNode): ReactNode[] {
  return Children.toArray(nodes).filter(Boolean)
}
