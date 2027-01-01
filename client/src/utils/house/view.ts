import type { Plant } from '../../types/plant'

// What the house shows in front of itself, as it lives in the address:
// nothing, a plant brought forward with its quick look (plant_id=3), or one room
// opened on its own (space_id=3).
export type HouseView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'room'; roomId: number }

// How far above the house's space a label may stand, into the gap under the
// page's title: the stage stops labels there and House clips them there.
export const LABEL_HEADROOM_PX = 48

export const HOUSE_VIEW: HouseView = { kind: 'house' }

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

function readId(search: URLSearchParams, key: string): number | null {
  const id = search.get(key)
  return id && /^\d+$/.test(id) ? Number(id) : null
}

export function readView(search: URLSearchParams): HouseView {
  const plantId = readId(search, 'plant_id')
  if (plantId !== null) return { kind: 'plant', plantId }

  const roomId = readId(search, 'space_id')
  return roomId === null ? HOUSE_VIEW : { kind: 'room', roomId }
}

// The address for a view, which names one thing at most.
export function viewSearch(current: URLSearchParams, view: HouseView): URLSearchParams {
  const next = new URLSearchParams(current)
  for (const key of ['plant_id', 'space_id']) next.delete(key)
  if (view.kind === 'plant') next.set('plant_id', String(view.plantId))
  if (view.kind === 'room') next.set('space_id', String(view.roomId))

  return next
}

export function viewsMatch(first: HouseView, second: HouseView): boolean {
  return viewSearch(new URLSearchParams(), first).toString() === viewSearch(new URLSearchParams(), second).toString()
}

// Kept with a history entry: the one before it is where the person came from, on
// the house, so the way out is Back. Without it the way out replaces the address,
// since Back could lead to another page (room level doc §8.1).
export const FROM_HOUSE = { fromHouse: true } as const

export function isFromHouse(entryState: unknown): boolean {
  return typeof entryState === 'object' && entryState !== null && 'fromHouse' in entryState
}

// Whether the address names one of the person's plants or rooms; anything else is the house.
export function judgeView(view: HouseView, plants: Plant[], roomIds: number[]): HouseView {
  if (view.kind === 'plant') return plants.some((plant) => plant.id === view.plantId) ? view : HOUSE_VIEW
  if (view.kind === 'room') return roomIds.includes(view.roomId) ? view : HOUSE_VIEW

  return view
}

// One word for a view, for an effect to run on its change.
export function viewKey(view: HouseView): string {
  return viewSearch(new URLSearchParams(), view).toString()
}
