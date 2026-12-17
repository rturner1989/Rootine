import { matchPath } from 'react-router-dom'

export type RouteDirection = 'forward' | 'back' | 'same' | 'none'

const TAB_DEPTH = 1
const DETAIL_DEPTH = 2
const DETAIL_PATTERNS = ['/plants/:id', '/encyclopedia/species/:id']

function pathnameOf(path: string): string {
  return path.split(/[?#]/)[0]
}

export function routeDepth(path: string): number {
  const pathname = pathnameOf(path)

  if (DETAIL_PATTERNS.some((pattern) => matchPath(pattern, pathname))) return DETAIL_DEPTH
  return TAB_DEPTH
}

export function routeDirection(fromPath: string, toPath: string): RouteDirection {
  if (pathnameOf(fromPath) === pathnameOf(toPath)) return 'none'

  const fromDepth = routeDepth(fromPath)
  const toDepth = routeDepth(toPath)

  if (toDepth > fromDepth) return 'forward'
  if (toDepth < fromDepth) return 'back'
  return 'same'
}
