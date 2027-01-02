import { describe, expect, it } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import type { Space } from '../../../src/types/space'
import { houseRooms, inHouseOrder, PLACES_PER_ROOM, roomKind, SHOWN_PER_ROOM } from '../../../src/utils/house/rooms'
import { plantRecord, spaceRecord, speciesRecord } from '../../helpers/records'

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

describe('inHouseOrder', () => {
  it('gives the rooms standing in the house as they were added, as the house draws them', () => {
    const spaces = [
      space({ id: 7, created_at: '2026-03-01T10:00:00Z' }),
      space({ id: 5, archived_at: '2026-04-01T00:00:00Z' }),
      space({ id: 3, created_at: '2026-01-01T10:00:00Z', category: 'outdoor' }),
    ]

    expect(inHouseOrder(spaces).map(({ id }) => id)).toEqual([3, 7])
    expect(houseRooms(spaces, []).map(({ id }) => id)).toEqual([3, 7])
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

  it('draws the five plants due that were added first, and a watering moves nobody', () => {
    const plants = Array.from({ length: 11 }, (_, index) =>
      plantRecord({
        id: 100 + index,
        space_id: 3,
        care_due: ['water'],
        created_at: `2026-01-${String(index + 10).padStart(2, '0')}T00:00:00Z`,
      }),
    )
    const drawn = houseRooms([lounge], [...plants].reverse())[0].plants.map((plant) => plant.id)
    const watered = plants.map((plant) => ({
      ...plant,
      last_watered_at: '2026-12-26T00:00:00Z',
      health_state: 'thriving' as const,
    }))

    expect(drawn).toHaveLength(SHOWN_PER_ROOM)
    expect(drawn).toEqual([100, 101, 102, 103, 104])
    expect(houseRooms([lounge], [...watered].reverse())[0].plants.map((plant) => plant.id)).toEqual(drawn)
  })

  it('draws the five most days late, in the order they were added, when more are due', () => {
    const plants = [1, 9, 2, 8, 3, 7, 4].map((late, index) =>
      plantRecord({
        id: 400 + index,
        space_id: 3,
        care_due: ['water'],
        days_until_water: -late,
        created_at: `2026-02-${String(index + 10).padStart(2, '0')}T00:00:00Z`,
      }),
    )
    const drawn = houseRooms([lounge], plants)[0].plants.map((plant) => plant.id)

    expect(drawn).toEqual([401, 403, 404, 405, 406])
  })

  it('breaks a tie in lateness by name, as Next few days does', () => {
    const names = ['Fig', 'Aloe', 'Ivy', 'Basil', 'Hoya', 'Cress', 'Daisy']
    const plants = names.map((nickname, index) =>
      plantRecord({ id: 500 + index, nickname, space_id: 3, care_due: ['water'], days_until_water: 0 }),
    )
    const drawn = houseRooms([lounge], plants)[0].plants.map((plant) => plant.plant.nickname)

    expect([...drawn].sort()).toEqual(['Aloe', 'Basil', 'Cress', 'Daisy', 'Fig'])
  })

  it('counts the plants due beyond the five drawn, and only those due', () => {
    const due = Array.from({ length: 11 }, (_, index) =>
      plantRecord({ id: 200 + index, space_id: 3, care_due: ['water'] }),
    )
    const resting = plantRecord({ id: 300, space_id: 3, care_due: [] })

    expect(houseRooms([lounge], [...due, resting])[0].moreDue).toBe(6)
    expect(houseRooms([lounge], due.slice(0, SHOWN_PER_ROOM))[0].moreDue).toBe(0)
  })

  it('draws a plant with no species leafy and chill, and a species by its shape and nature', () => {
    const plants = [
      plantRecord({ id: 1, space_id: 3, species: null, health_state: 'thirsty', care_due: ['water'] }),
      plantRecord({
        id: 2,
        space_id: 3,
        care_due: ['feed'],
        species: speciesRecord({ shape: 'cactus', personality: 'stoic' }),
      }),
    ]

    expect(houseRooms([lounge], plants)[0].plants.map((plant) => plant.look)).toEqual([
      { shape: 'leafy', healthState: 'thirsty', personality: 'chill' },
      { shape: 'cactus', healthState: 'thriving', personality: 'stoic' },
    ])
  })

  it('keeps an empty room', () => {
    expect(houseRooms([lounge], [])).toEqual([
      {
        id: 3,
        space: lounge,
        name: 'Lounge',
        kind: 'living',
        outdoor: false,
        plants: [],
        plantCount: 0,
        needCare: 0,
        moreDue: 0,
      },
    ])
  })

  it('names a room as displayed and draws only its plants with care due', () => {
    const plants = Array.from({ length: 11 }, (_, index) => {
      const careDue: Plant['care_due'] = index < 3 ? ['water'] : []
      return plantRecord({ id: 200 + index, space_id: 3, care_due: careDue })
    })
    const [room] = houseRooms([{ ...lounge, name: 'living ROOM' }], plants)

    expect(room.name).toBe('Living Room')
    expect(room.plants.map((plant) => plant.id)).toEqual([200, 201, 202])
    expect(room.plants[0].plant.id).toBe(200)
  })
})

describe('houseRooms with a plant brought forward', () => {
  const lounge = space({ id: 3, name: 'Lounge', icon: 'couch' })
  const due = Array.from({ length: 7 }, (_, index) =>
    plantRecord({
      id: 600 + index,
      space_id: 3,
      care_due: ['water'],
      days_until_water: -(7 - index),
      created_at: `2026-03-${String(index + 10).padStart(2, '0')}T00:00:00Z`,
    }),
  )

  it('keeps it drawn in its room, in the order added, when it is beyond the five', () => {
    const drawn = houseRooms([lounge], due, { keepPlantId: 606, openRoomId: null })[0].plants.map((plant) => plant.id)

    expect(drawn).toEqual([600, 601, 602, 603, 604, 606])
  })

  it('keeps it drawn once it no longer needs care', () => {
    const watered = plantRecord({ id: 700, space_id: 3, care_due: [], created_at: '2026-01-01T00:00:00Z' })
    const drawn = houseRooms([lounge], [...due, watered], { keepPlantId: 700, openRoomId: null })[0].plants.map(
      (plant) => plant.id,
    )

    expect(drawn).toEqual([700, 600, 601, 602, 603, 604])
  })

  it('counts only the plants that need care, whatever is kept drawn', () => {
    const watered = plantRecord({ id: 700, space_id: 3, care_due: [], created_at: '2026-01-01T00:00:00Z' })
    const [room] = houseRooms([lounge], [...due, watered], { keepPlantId: 700, openRoomId: null })

    expect(room.plants).toHaveLength(6)
    expect(room.needCare).toBe(7)
    expect(room.moreDue).toBe(2)
  })

  it('draws it once when it is already among the five, and leaves other rooms alone', () => {
    const kitchen = space({ id: 4, name: 'Kitchen', icon: 'kitchen', created_at: '2026-02-01T00:00:00Z' })
    const rooms = houseRooms([lounge, kitchen], due, { keepPlantId: 600, openRoomId: null })

    expect(rooms[0].plants.map((plant) => plant.id)).toEqual([600, 601, 602, 603, 604])
    expect(rooms[1].plants).toEqual([])
  })

  it('does not change the count of plants due beyond the five', () => {
    expect(houseRooms([lounge], due, { keepPlantId: 606, openRoomId: null })[0].moreDue).toBe(2)
  })
})

describe('houseRooms with a room open', () => {
  const lounge = space({ id: 3, name: 'Lounge', icon: 'couch' })
  const open = { keepPlantId: null, openRoomId: 3 }

  // Added in the order of their ids; the first `due` of them from the end need
  // care, the last one added the most days late.
  function plantsOf(total: number, due: number, spaceId = 3): Plant[] {
    return Array.from({ length: total }, (_, index) => {
      const late = index - (total - due) + 1
      const careDue: Plant['care_due'] = late > 0 ? ['water'] : []
      return plantRecord({
        id: spaceId * 100 + index,
        space_id: spaceId,
        care_due: careDue,
        days_until_water: -late,
        created_at: `2026-03-${String(index + 1).padStart(2, '0')}T00:00:00Z`,
      })
    })
  }
  const idsOf = (rooms: ReturnType<typeof houseRooms>, index = 0) => rooms[index].plants.map((plant) => plant.id)

  it.each([
    ['no plants', 0, 0, []],
    ['three, none needing care', 3, 0, [300, 301, 302]],
    ['six, two needing care', 6, 2, [300, 301, 302, 303, 304, 305]],
    ['twelve, three needing care: those, then the first added', 12, 3, [300, 301, 302, 303, 304, 309, 310, 311]],
    ['twelve, ten needing care: the most days late', 12, 10, [304, 305, 306, 307, 308, 309, 310, 311]],
  ])('draws of %s', (_what, total, due, drawn) => {
    const plants = plantsOf(total, due)
    expect(idsOf(houseRooms([lounge], [...plants].reverse(), open))).toEqual(drawn)
  })

  it('draws a plant left to the rain as one that needs nothing', () => {
    const rained = plantRecord({ id: 1, space_id: 3, care_due: [], left_to_rain: true, days_until_water: -1 })
    const [room] = houseRooms([lounge], [rained], open)

    expect(room.plants.map((plant) => plant.id)).toEqual([1])
    expect(room.needCare).toBe(0)
  })

  it('never draws a ninth, whichever plant was brought forward before', () => {
    const drawn = idsOf(houseRooms([lounge], plantsOf(12, 0), { keepPlantId: 311, openRoomId: 3 }))

    expect(drawn).toHaveLength(PLACES_PER_ROOM)
    expect(drawn).not.toContain(311)
  })

  it('leaves the other rooms as the house draws them', () => {
    const kitchen = space({ id: 4, name: 'Kitchen', icon: 'kitchen', created_at: '2026-02-01T00:00:00Z' })
    const rooms = houseRooms([lounge, kitchen], [...plantsOf(3, 0), ...plantsOf(9, 7, 4)], open)

    expect(idsOf(rooms, 1)).toHaveLength(SHOWN_PER_ROOM)
    expect(idsOf(houseRooms([lounge, kitchen], plantsOf(3, 0)))).toEqual([])
  })
})
