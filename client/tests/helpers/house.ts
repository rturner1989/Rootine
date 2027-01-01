import type { HousePlant, HouseRoom } from '../../src/utils/house/rooms'
import type { PlantLook } from '../../src/utils/plant/pictures'
import { plantRecord, spaceRecord } from './records'

// A room as houseRooms() hands it to the scene.
export function houseRoom(overrides: Partial<HouseRoom> & Pick<HouseRoom, 'id'>): HouseRoom {
  const plants = overrides.plants ?? []
  return {
    space: spaceRecord({ id: overrides.id, name: overrides.name ?? 'Room' }),
    name: 'Room',
    kind: 'other',
    outdoor: false,
    plants,
    plantCount: plants.length + (overrides.moreDue ?? 0),
    needCare: plants.length + (overrides.moreDue ?? 0),
    moreDue: 0,
    ...overrides,
  }
}

// Only plants with care due are on the house, so a stand-in plant has water due today.
export function housePlant(id: number, look: Partial<PlantLook> = {}): HousePlant {
  return {
    id,
    look: { shape: 'fern', healthState: 'thriving', personality: 'chill', ...look },
    plant: plantRecord({ id, nickname: `Plant ${id}`, care_due: ['water'], days_until_water: 0 }),
  }
}
