import { useLocation } from 'react-router-dom'
import { readView } from '../utils/house/view'
import { useHomeView } from './useHomeView'
import { useSpaces } from './useSpaces'

// The weather shows on Home where it has a purpose: everywhere but in an indoor
// room open on the house (room level doc §6.14).
export function useShowsWeather(): boolean {
  const { pathname, search } = useLocation()
  const { view: homeView } = useHomeView()
  const { data: spaces, isPending } = useSpaces()
  if (pathname !== '/') return false

  const shown = readView(new URLSearchParams(search))
  if (homeView !== 'house' || shown.kind !== 'room') return true
  if (isPending) return false

  const space = spaces?.find(({ id, archived_at }) => id === shown.roomId && !archived_at)
  return space?.category !== 'indoor'
}
