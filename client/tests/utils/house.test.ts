import { describe, expect, it } from 'vitest'
import type { Space } from '../../src/types/space'
import { houseRooms, PLACES_PER_ROOM, roomKind } from '../../src/utils/house'
import { plantRecord, spaceRecord, speciesRecord } from '../helpers/records'

function space(overrides: Partial<Space>): Space {
  return spaceRecord(overrides)
}

describe('roomKind', () => {
  it.each([
    ['couch', 'indoor', 'living'],
    ['bed', 'indoor', 'bedroom'],
    ['kitchen', 'indoor', 'kitchen'],
    ['bath', 'indoor', 'bathroom'],
    ['desk', 'indoor', 'office'],
    ['study', 'indoor', 'office'],
    ['hallway', 'indoor', 'other'],
    [null, 'indoor', 'other'],
    ['', 'indoor', 'other'],
    ['balcony', 'indoor', 'other'],
    ['balcony', 'outdoor', 'balcony'],
    ['patio', 'outdoor', 'balcony'],
    ['garden_bed', 'outdoor', 'garden'],
    ['couch', 'outdoor', 'garden'],
    [null, 'outdoor', 'garden'],
    ['', 'outdoor', 'garden'],
  ] as const)('a space with icon %s, %s, is a %s', (icon, category, kind) => {
    expect(roomKind(space({ icon, category }))).toBe(kind)
  })
})

describe('houseRooms', () => {
  const kitchen = space({ id: 7, name: 'Kitchen', icon: 'kitchen', created_at: '2026-03-01T10:00:00Z' })
  const lounge = space({ id: 3, name: 'Lounge', icon: 'couch', created_at: '2026-01-01T10:00:00Z' })

  it('orders rooms by when they were added, not by name, need or the order they arrive', () => {
    expect(houseRooms([kitchen, lounge], []).map((room) => room.id)).toEqual([3, 7])
    expect(houseRooms([{ ...lounge, name: 'Zebra room' }, kitchen], []).map((room) => room.id)).toEqual([3, 7])
  })

  it('compares moments, not text, and falls back to the id for the same instant', () => {
    const offset = space({ id: 9, created_at: '2026-01-01T11:00:00+02:00' })
    const sameInstant = [
      space({ id: 5, created_at: '2026-02-01T00:00:00Z' }),
      space({ id: 4, created_at: '2026-02-01T00:00:00.000Z' }),
    ]

    expect(houseRooms([lounge, offset], []).map((room) => room.id)).toEqual([9, 3])
    expect(houseRooms(sameInstant, []).map((room) => room.id)).toEqual([4, 5])
  })

  it('leaves archived spaces out', () => {
    expect(
      houseRooms([lounge, { ...kitchen, archived_at: '2026-04-01T00:00:00Z' }], []).map((room) => room.id),
    ).toEqual([3])
  })

  it('draws the eight plants added first, and a watering moves nobody', () => {
    const plants = Array.from({ length: 11 }, (_, index) =>
      plantRecord({
        id: 100 + index,
        space_id: 3,
        created_at: `2026-01-${String(index + 10).padStart(2, '0')}T00:00:00Z`,
      }),
    )
    const drawn = houseRooms([lounge], [...plants].reverse())[0].plants.map((plant) => plant.id)
    const watered = plants.map((plant) => ({
      ...plant,
      last_watered_at: '2026-12-26T00:00:00Z',
      health_state: 'thriving' as const,
    }))

    expect(drawn).toHaveLength(PLACES_PER_ROOM)
    expect(drawn).toEqual([100, 101, 102, 103, 104, 105, 106, 107])
    expect(houseRooms([lounge], [...watered].reverse())[0].plants.map((plant) => plant.id)).toEqual(drawn)
  })

  it('draws a plant with no species leafy and chill, and a species by its shape and nature', () => {
    const plants = [
      plantRecord({ id: 1, space_id: 3, species: null, health_state: 'thirsty' }),
      plantRecord({ id: 2, space_id: 3, species: speciesRecord({ shape: 'cactus', personality: 'stoic' }) }),
    ]

    expect(houseRooms([lounge], plants)[0].plants.map((plant) => plant.look)).toEqual([
      { shape: 'leafy', healthState: 'thirsty', personality: 'chill' },
      { shape: 'cactus', healthState: 'thriving', personality: 'stoic' },
    ])
  })

  it('keeps an empty room', () => {
    expect(houseRooms([lounge], [])).toEqual([{ id: 3, kind: 'living', outdoor: false, plants: [] }])
  })
})
