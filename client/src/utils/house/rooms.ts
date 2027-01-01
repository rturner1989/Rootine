import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { byCareNeeded } from '../care/order'
import { type PlantLook, plantLook } from '../plant/pictures'
import { formatSpaceName } from '../spaceIcons'

export const ROOM_KINDS = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'other', 'garden', 'balcony'] as const
export type RoomKind = (typeof ROOM_KINDS)[number]
// The house draws only plants with care due now, at most five in a room: the
// ones most days late, since a person acts on what they see. An opened room
// draws the others too, up to its eight places. moreDue counts the due ones the
// house leaves out, and plantCount every plant in the room.
export type HousePlant = { id: number; look: PlantLook; plant: Plant }
export type HouseRoom = {
  id: number
  space: Space
  name: string
  kind: RoomKind
  outdoor: boolean
  plants: HousePlant[]
  plantCount: number
  needCare: number
  moreDue: number
}

// How many plants a room draws, in the first of its eight places; Next few
// days shows as many a row, so the card and the drawing count alike (Rob,
// 29 Dec 2026).
export const SHOWN_PER_ROOM = 5

// Each kind of room in scene/house/rooms.ts has as many places for a plant.
export const PLACES_PER_ROOM = 8

// An opened room that draws more plants than this tags only the one pointed at.
export const MOST_TAGS = 4

// Icons with furniture of their own. Every other icon, or none, borrows the
// plain set for its side (house doc §11, step 2).
const INDOOR_KINDS: Partial<Record<string, RoomKind>> = {
  couch: 'living',
  bed: 'bedroom',
  kitchen: 'kitchen',
  bath: 'bathroom',
  desk: 'office',
  study: 'office',
}
const BALCONY_ICONS = new Set(['balcony', 'patio'])

export function roomKind(space: Space): RoomKind {
  const icon = space.icon ?? ''
  if (space.category === 'outdoor') return BALCONY_ICONS.has(icon) ? 'balcony' : 'garden'

  return INDOOR_KINDS[icon] ?? 'other'
}

// In the order things were added, so watering, renaming or a refresh never
// moves one from its place. Compared as moments, not as text; equal moments
// fall back to id. (Which five a crowded room draws breaks ties in lateness by
// name first, as Next few days does, so a rename can change those.)
function byAdded<Added extends { id: number; created_at: string }>(first: Added, second: Added): number {
  return Date.parse(first.created_at) - Date.parse(second.created_at) || first.id - second.id
}

// The rooms standing in the house, as the rail and the steps between them go.
export function inHouseOrder(spaces: Space[]): Space[] {
  return spaces.filter((space) => !space.archived_at).sort(byAdded)
}

function drawnInOpened(inRoom: Plant[], due: Plant[]): Plant[] {
  const rest = inRoom.filter((plant) => !due.includes(plant)).sort(byAdded)
  return [...due, ...rest].slice(0, PLACES_PER_ROOM)
}

function drawnOnHouse(inRoom: Plant[], due: Plant[], keepPlantId: number | null): Plant[] {
  const shown = due.slice(0, SHOWN_PER_ROOM)
  const kept = inRoom.find((plant) => plant.id === keepPlantId)
  return kept && !shown.includes(kept) ? [...shown, kept] : shown
}

// keepPlantId: the plant brought forward. It stays drawn in its room while it
// is forward, even once it no longer needs care or was never among the five, so
// it can come forward from its place and go back to it.
// openRoomId: the room standing open, which draws the plants that need nothing too.
type Drawn = { keepPlantId: number | null; openRoomId: number | null }

export function houseRooms(
  spaces: Space[],
  plants: Plant[],
  { keepPlantId, openRoomId }: Drawn = { keepPlantId: null, openRoomId: null },
): HouseRoom[] {
  return inHouseOrder(spaces).map((space) => {
    const inRoom = plants.filter((plant) => plant.space_id === space.id)
    const due = inRoom
      .filter((plant) => plant.care_due.length > 0)
      .sort((first, second) => byCareNeeded(first, second) || byAdded(first, second))
    const shown = space.id === openRoomId ? drawnInOpened(inRoom, due) : drawnOnHouse(inRoom, due, keepPlantId)
    return {
      id: space.id,
      space,
      name: formatSpaceName(space.name),
      kind: roomKind(space),
      outdoor: space.category === 'outdoor',
      plants: shown.sort(byAdded).map((plant) => ({ id: plant.id, look: plantLook(plant), plant })),
      plantCount: inRoom.length,
      needCare: due.length,
      moreDue: Math.max(0, due.length - SHOWN_PER_ROOM),
    }
  })
}
