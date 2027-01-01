import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { byCareNeeded } from '../care/order'
import { type PlantLook, plantLook } from '../plant/pictures'
import { formatSpaceName } from '../spaceIcons'

export type RoomKind = 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'office' | 'other' | 'garden' | 'balcony'
// The house draws only plants with care due now, at most five in a room: the
// ones most days late, since a person acts on what they see. It counts only
// those; the room list shows every plant. moreDue counts the rest due, and
// plantCount every plant in the room.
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

// keepPlantId: the plant brought forward. It stays drawn in its room while it
// is forward, even once it no longer needs care or was never among the five, so
// it can come forward from its place and go back to it.
export function houseRooms(spaces: Space[], plants: Plant[], keepPlantId: number | null = null): HouseRoom[] {
  return spaces
    .filter((space) => !space.archived_at)
    .sort(byAdded)
    .map((space) => {
      const inRoom = plants.filter((plant) => plant.space_id === space.id)
      const due = inRoom.filter((plant) => plant.care_due.length > 0)
      const shown = [...due]
        .sort((first, second) => byCareNeeded(first, second) || byAdded(first, second))
        .slice(0, SHOWN_PER_ROOM)
      const kept = inRoom.find((plant) => plant.id === keepPlantId)
      if (kept && !shown.includes(kept)) shown.push(kept)
      shown.sort(byAdded)
      return {
        id: space.id,
        space,
        name: formatSpaceName(space.name),
        kind: roomKind(space),
        outdoor: space.category === 'outdoor',
        plants: shown.map((plant) => ({ id: plant.id, look: plantLook(plant), plant })),
        plantCount: inRoom.length,
        needCare: due.length,
        moreDue: Math.max(0, due.length - SHOWN_PER_ROOM),
      }
    })
}
