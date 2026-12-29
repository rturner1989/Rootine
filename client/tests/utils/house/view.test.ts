import { describe, expect, it } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import { nextFewDays } from '../../../src/utils/home/nextFewDays'
import { houseRooms, SHOWN_PER_ROOM } from '../../../src/utils/house/rooms'
import { HOUSE_VIEW, judgeView, listContent, readView, viewSearch } from '../../../src/utils/house/view'
import { plantRecord, spaceRecord } from '../../helpers/records'

const TODAY = '2026-12-29'
const kitchen = spaceRecord({ id: 7, name: 'kitchen', icon: 'kitchen' })

function search(query: string) {
  return new URLSearchParams(query)
}

// Seven plants in the kitchen, each a day later than the last, so the order
// they need care in is the reverse of their ids.
function crowdedKitchen(): Plant[] {
  return Array.from({ length: 7 }, (_, index) =>
    plantRecord({
      id: 10 + index,
      nickname: `Plant ${index}`,
      space_id: kitchen.id,
      space: kitchen,
      care_due: ['water'],
      days_until_water: -(index + 1),
      created_at: `2026-01-${String(index + 10).padStart(2, '0')}T00:00:00Z`,
    }),
  )
}

describe('readView', () => {
  it.each([
    ['', HOUSE_VIEW],
    ['plant_id=3', { kind: 'plant', plantId: 3 }],
    ['plant_id=3&more=space-7', { kind: 'plant', plantId: 3 }],
    ['plant_id=abc', HOUSE_VIEW],
    ['more=space-7', { kind: 'list', list: { kind: 'space', spaceId: 7 } }],
    ['more=space-x', HOUSE_VIEW],
    ['more=day-overdue', { kind: 'list', list: { kind: 'day', row: 'overdue' } }],
    ['more=day-0', { kind: 'list', list: { kind: 'day', row: 0 } }],
    ['more=day-4', { kind: 'list', list: { kind: 'day', row: 4 } }],
    ['more=day-12', HOUSE_VIEW],
    ['more=week-1', HOUSE_VIEW],
    ['more=space', HOUSE_VIEW],
  ])('reads "%s"', (query, view) => {
    expect(readView(search(query))).toEqual(view)
  })
})

describe('viewSearch', () => {
  it('drops space_id and the other view, and keeps the rest', () => {
    const next = viewSearch(search('view=house&space_id=4&more=day-0'), { kind: 'plant', plantId: 9 })

    expect(next.toString()).toBe('view=house&plant_id=9')
  })

  it('writes a list', () => {
    expect(viewSearch(search('plant_id=9'), { kind: 'list', list: { kind: 'space', spaceId: 7 } }).toString()).toBe(
      'more=space-7',
    )
    expect(viewSearch(search(''), { kind: 'list', list: { kind: 'day', row: 'overdue' } }).toString()).toBe(
      'more=day-overdue',
    )
  })

  it('writes the house as no view at all', () => {
    expect(viewSearch(search('view=house&plant_id=9'), HOUSE_VIEW).toString()).toBe('view=house')
  })

  it('leaves the search it was given alone', () => {
    const current = search('plant_id=9')
    viewSearch(current, HOUSE_VIEW)

    expect(current.toString()).toBe('plant_id=9')
  })
})

describe('judgeView', () => {
  const plants = crowdedKitchen()
  const rooms = houseRooms([kitchen], plants)
  const days = nextFewDays(plants, TODAY)

  it('keeps a plant that is the person’s, and sends an unknown one to the house', () => {
    expect(judgeView({ kind: 'plant', plantId: 12 }, plants, rooms, days)).toEqual({ kind: 'plant', plantId: 12 })
    expect(judgeView({ kind: 'plant', plantId: 999 }, plants, rooms, days)).toEqual(HOUSE_VIEW)
  })

  it('keeps a list with plants in it, and sends an empty one to the house', () => {
    const roomList = { kind: 'list', list: { kind: 'space', spaceId: kitchen.id } } as const
    const emptyRow = { kind: 'list', list: { kind: 'day', row: 0 } } as const

    expect(judgeView(roomList, plants, rooms, days)).toEqual(roomList)
    expect(judgeView(emptyRow, plants, rooms, days)).toEqual(HOUSE_VIEW)
    expect(judgeView({ kind: 'list', list: { kind: 'space', spaceId: 99 } }, plants, rooms, days)).toEqual(HOUSE_VIEW)
  })

  it('keeps the house', () => {
    expect(judgeView(HOUSE_VIEW, [], [], [])).toEqual(HOUSE_VIEW)
  })
})

describe('listContent', () => {
  it('lists a room’s plants due that are not drawn, the most in need first', () => {
    const plants = crowdedKitchen()
    const resting = plantRecord({ id: 50, space_id: kitchen.id, space: kitchen, care_due: [] })
    const elsewhere = plantRecord({ id: 51, space_id: 99, care_due: ['water'], days_until_water: -1 })
    const all = [...plants, resting, elsewhere]
    const content = listContent({ kind: 'space', spaceId: kitchen.id }, all, houseRooms([kitchen], all), [])

    expect(content?.eyebrow).toBe('Kitchen · needs care')
    expect(content?.title).toBe('2 more in Kitchen')
    expect(content?.plants.map(({ id }) => id)).toEqual([11, 10])
  })

  it('is null for a room whose plants due are all drawn, or a room that is not there', () => {
    const plants = crowdedKitchen().slice(0, SHOWN_PER_ROOM)
    const rooms = houseRooms([kitchen], plants)

    expect(listContent({ kind: 'space', spaceId: kitchen.id }, plants, rooms, [])).toBeNull()
    expect(listContent({ kind: 'space', spaceId: 99 }, plants, rooms, [])).toBeNull()
  })

  it('lists the overdue plants beyond the first five chips', () => {
    const plants = crowdedKitchen()
    const days = nextFewDays(plants, TODAY)
    const overdue = listContent({ kind: 'day', row: 'overdue' }, plants, [], days)
    expect(overdue?.eyebrow).toBe('Overdue · next few days')
    expect(overdue?.title).toBe('2 more overdue')
    expect(overdue?.plants.map(({ id }) => id)).toEqual([11, 10])
  })

  it('names a day row by its day', () => {
    const plants = Array.from({ length: 6 }, (_, index) =>
      plantRecord({ id: 70 + index, nickname: `Fern ${index}`, days_until_water: 1, days_until_feed: null }),
    )
    const content = listContent({ kind: 'day', row: 1 }, plants, [], nextFewDays(plants, TODAY))

    expect(content?.eyebrow).toBe('Tomorrow · next few days')
    expect(content?.title).toBe('1 more for tomorrow')
    expect(content?.plants.map(({ id }) => id)).toEqual([75])
  })

  it('is null for a row with five chips or fewer, or no row at all', () => {
    const plants = crowdedKitchen().slice(0, SHOWN_PER_ROOM)
    const days = nextFewDays(plants, TODAY)

    expect(listContent({ kind: 'day', row: 'overdue' }, plants, [], days)).toBeNull()
    expect(listContent({ kind: 'day', row: 3 }, plants, [], days)).toBeNull()
  })
})
