import type { HomeView } from '../../types/user'
import type { HouseView } from '../house/view'

// Why the house can't be shown:
//
//   no-3d       the browser gives no 3D graphics
//   not-loaded  the 3D code did not arrive, or would not start
//   lost        the browser took the drawing away during the visit
export type HouseFailure = 'no-3d' | 'not-loaded' | 'lost'

// asked: the address wants the list for now (view=simple).
export type StandInReason = HouseFailure | 'asked'

// standIn is null unless the Simple view is there in the house's place.
export type HomeShows = { view: HomeView; standIn: StandInReason | null }

type Facts = { saved: HomeView; failure: HouseFailure | null; search: URLSearchParams }

export function homeShows({ saved, failure, search }: Facts): HomeShows {
  if (saved === 'simple') return { view: 'simple', standIn: null }
  if (failure) return { view: 'simple', standIn: failure }
  if (search.get('view') === 'simple') return { view: 'simple', standIn: 'asked' }

  return { view: 'house', standIn: null }
}

// The list for now, at the room that is open on the house, if one is.
export function listForNow(view: HouseView): string {
  const atRoom = view.kind === 'room' ? `&space_id=${view.roomId}` : ''
  return `/?view=simple${atRoom}`
}

// The same address without its ask for the list.
export function withoutView(search: URLSearchParams): string {
  const next = new URLSearchParams(search)
  next.delete('view')
  return next.toString()
}

// The same address without the room it names either, for a change of saved view:
// the other view starts fresh (room level doc §6.1).
export function withoutPlace(search: URLSearchParams): string {
  const next = new URLSearchParams(withoutView(search))
  next.delete('space_id')
  return next.toString()
}
