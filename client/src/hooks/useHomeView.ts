import { useSearchParams } from 'react-router-dom'
import { type HomeShows, homeShows } from '../utils/home/view'
import { useAuth } from './useAuth'
import { useVisit } from './useVisit'

// What Home shows at the address on screen, which off Home means nothing.
export function useHomeView(): HomeShows {
  const { user } = useAuth()
  const { houseFailure } = useVisit()
  const [search] = useSearchParams()
  return homeShows({ saved: user?.home_view ?? 'house', failure: houseFailure, search })
}
