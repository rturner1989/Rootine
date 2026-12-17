import type { ReactNode } from 'react'

export function nodeList(nodes: ReactNode): ReactNode[] {
  if (Array.isArray(nodes)) return nodes.filter(Boolean)
  if (nodes) return [nodes]
  return []
}
