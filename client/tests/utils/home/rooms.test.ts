import { describe, expect, it } from 'vitest'
import { homeRooms } from '../../../src/utils/home/rooms'
import { plantRecord, spaceRecord } from '../../helpers/records'

const spaces = [
  spaceRecord({ id: 1, name: 'Bathroom' }),
  spaceRecord({ id: 2, name: 'Kitchen' }),
  spaceRecord({ id: 3, name: 'Study' }),
]

describe('homeRooms', () => {
  it('puts the rooms with most waiting first and leaves the rest where the server put them', () => {
    const rooms = homeRooms(spaces, [
      plantRecord({ id: 1, space_id: 1 }),
      plantRecord({ id: 2, space_id: 3, care_due: ['water'], days_until_water: 0 }),
    ])

    expect(rooms.map((room) => room.space.name)).toEqual(['Study', 'Bathroom', 'Kitchen'])
    expect(rooms.map((room) => room.plants.length)).toEqual([1, 1, 0])
  })

  it('lists empty rooms after every room with plants', () => {
    const rooms = homeRooms(spaces, [plantRecord({ id: 1, space_id: 3 })])

    expect(rooms.map((room) => room.space.name)).toEqual(['Study', 'Bathroom', 'Kitchen'])
  })

  it('counts as waiting only what the server calls due, so a watering held for rain is not', () => {
    const held = plantRecord({
      id: 1,
      nickname: 'Held',
      left_to_rain: true,
      water_status: 'overdue',
      days_until_water: -2,
    })
    const heldAndHungry = { ...held, id: 2, nickname: 'Hungry', care_due: ['feed' as const], days_until_feed: 0 }
    const [room] = homeRooms([spaces[0]], [held, heldAndHungry])

    expect(room.waiting.map((plant) => plant.nickname)).toEqual(['Hungry'])
    expect(room.plants.map((plant) => plant.nickname)).toEqual(['Hungry', 'Held'])
  })
})
