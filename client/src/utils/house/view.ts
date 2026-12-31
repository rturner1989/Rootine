import type { Plant } from '../../types/plant'

// What the house shows in front of itself, as it lives in the address:
// nothing, or a plant brought forward with its quick look (plant_id=3).
export type HouseView = { kind: 'house' } | { kind: 'plant'; plantId: number }

// How far above the house's space a label may stand, into the gap under the
// page's title: the stage stops labels there and House clips them there.
export const LABEL_HEADROOM_PX = 48

export const HOUSE_VIEW: HouseView = { kind: 'house' }

// Whether Home's address asks for the house rather than the Simple view.
export function asksForHouse(search: URLSearchParams): boolean {
  return search.get('view') === 'house'
}

// The details column takes the right 54% of the house, as the prototype's
// does, with its words after a gap at its left. The scene stands the plant
// forward against the words, with the house behind it. The column and the
// scene both read this rule.
const DETAILS_SHARE = 0.54
const PLANT_SLOT_PX = 312
export const DETAILS_WIDTH_CSS = `${DETAILS_SHARE * 100}%`
export const PLANT_SLOT_CSS = `${PLANT_SLOT_PX}px`

export function detailsTextWidth(houseWidth: number): number {
  return Math.max(0, houseWidth * DETAILS_SHARE - PLANT_SLOT_PX)
}

export function readView(search: URLSearchParams): HouseView {
  const plantId = search.get('plant_id')
  if (plantId && /^\d+$/.test(plantId)) return { kind: 'plant', plantId: Number(plantId) }

  return HOUSE_VIEW
}

// The address for a view: opening one drops space_id, which named a room to
// arrive at.
export function viewSearch(current: URLSearchParams, view: HouseView): URLSearchParams {
  const next = new URLSearchParams(current)
  for (const key of ['plant_id', 'space_id']) next.delete(key)
  if (view.kind === 'plant') next.set('plant_id', String(view.plantId))

  return next
}

// Whether the address names one of the person's plants; anything else is the house.
export function judgeView(view: HouseView, plants: Plant[]): HouseView {
  if (view.kind === 'plant') return plants.some((plant) => plant.id === view.plantId) ? view : HOUSE_VIEW

  return view
}
