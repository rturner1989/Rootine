import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { type PlantLook, plantLook } from '../plant/pictures'
import { formatSpaceName } from '../spaceIcons'

export type RoomKind = 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'office' | 'other' | 'garden' | 'balcony'
// The house draws only plants with care due now, the first eight of them in a
// room, and counts only those; the room list shows every plant. moreDue counts
// the plants due beyond the eight places.
export type HousePlant = { id: number; look: PlantLook; plant: Plant }
export type HouseRoom = {
  id: number
  space: Space
  name: string
  kind: RoomKind
  outdoor: boolean
  plants: HousePlant[]
  moreDue: number
}

export const PLACES_PER_ROOM = 8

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
// moves one. Compared as moments, not as text; equal moments fall back to id.
function byAdded<Added extends { id: number; created_at: string }>(first: Added, second: Added): number {
  return Date.parse(first.created_at) - Date.parse(second.created_at) || first.id - second.id
}

export function houseRooms(spaces: Space[], plants: Plant[]): HouseRoom[] {
  return spaces
    .filter((space) => !space.archived_at)
    .sort(byAdded)
    .map((space) => {
      const due = plants.filter((plant) => plant.space_id === space.id && plant.care_due.length > 0).sort(byAdded)
      return {
        id: space.id,
        space,
        name: formatSpaceName(space.name),
        kind: roomKind(space),
        outdoor: space.category === 'outdoor',
        plants: due.slice(0, PLACES_PER_ROOM).map((plant) => ({ id: plant.id, look: plantLook(plant), plant })),
        moreDue: Math.max(0, due.length - PLACES_PER_ROOM),
      }
    })
}
