import { describe, expect, it } from 'vitest'
import {
  detailsTextWidth,
  FROM_HOUSE,
  HOUSE_VIEW,
  isFromHouse,
  judgeView,
  readView,
  viewKey,
  viewSearch,
  viewsMatch,
} from '../../../src/utils/house/view'
import { plantRecord } from '../../helpers/records'

function search(query: string) {
  return new URLSearchParams(query)
}

describe('readView', () => {
  it.each([
    ['', HOUSE_VIEW],
    ['plant_id=3', { kind: 'plant', plantId: 3 }],
    ['plant_id=abc', HOUSE_VIEW],
    ['more=space-7', HOUSE_VIEW],
    ['space_id=7', { kind: 'room', roomId: 7 }],
    ['space_id=abc', HOUSE_VIEW],
    ['space_id=', HOUSE_VIEW],
    ['space_id=-7', HOUSE_VIEW],
    ['plant_id=3&space_id=7', { kind: 'plant', plantId: 3 }],
    ['plant_id=abc&space_id=7', { kind: 'room', roomId: 7 }],
  ])('reads "%s"', (query, view) => {
    expect(readView(search(query))).toEqual(view)
  })
})

describe('viewSearch', () => {
  it('drops space_id and keeps the rest', () => {
    const next = viewSearch(search('view=simple&space_id=4'), { kind: 'plant', plantId: 9 })

    expect(next.toString()).toBe('view=simple&plant_id=9')
  })

  it('names one thing at most, so a room drops the plant', () => {
    expect(viewSearch(search('plant_id=9&view=simple'), { kind: 'room', roomId: 4 }).toString()).toBe(
      'view=simple&space_id=4',
    )
  })

  it('writes the house as no view at all', () => {
    expect(viewSearch(search('view=simple&plant_id=9'), HOUSE_VIEW).toString()).toBe('view=simple')
  })

  it('leaves the search it was given alone', () => {
    const current = search('plant_id=9')
    viewSearch(current, HOUSE_VIEW)

    expect(current.toString()).toBe('plant_id=9')
  })
})

describe('judgeView', () => {
  const plants = [plantRecord({ id: 12 })]

  it('keeps a plant that is the person’s, and sends an unknown one to the house', () => {
    expect(judgeView({ kind: 'plant', plantId: 12 }, plants, [])).toEqual({ kind: 'plant', plantId: 12 })
    expect(judgeView({ kind: 'plant', plantId: 999 }, plants, [])).toEqual(HOUSE_VIEW)
  })

  it('keeps a room that is on the house, and sends any other to the house', () => {
    expect(judgeView({ kind: 'room', roomId: 4 }, plants, [4, 5])).toEqual({ kind: 'room', roomId: 4 })
    expect(judgeView({ kind: 'room', roomId: 12 }, plants, [4, 5])).toEqual(HOUSE_VIEW)
  })

  it('keeps the house', () => {
    expect(judgeView(HOUSE_VIEW, [], [])).toEqual(HOUSE_VIEW)
  })
})

describe('viewsMatch and viewKey', () => {
  it('tell a plant from a room with the same id', () => {
    const plant = { kind: 'plant', plantId: 4 } as const
    const room = { kind: 'room', roomId: 4 } as const

    expect(viewsMatch(room, { kind: 'room', roomId: 4 })).toBe(true)
    expect(viewsMatch(room, plant)).toBe(false)
    expect(viewsMatch(room, HOUSE_VIEW)).toBe(false)
    expect(new Set([plant, room, HOUSE_VIEW].map(viewKey)).size).toBe(3)
  })
})

describe('isFromHouse', () => {
  it.each([
    [FROM_HOUSE, true],
    [null, false],
    ['fromHouse', false],
    [{ other: true }, false],
  ])('reads %o', (entryState, isMarked) => {
    expect(isFromHouse(entryState)).toBe(isMarked)
  })
})

describe('detailsTextWidth', () => {
  it('is the column\u2019s 54% less the gap before the words, and never below nothing', () => {
    expect(detailsTextWidth(1000)).toBe(228)
    expect(detailsTextWidth(400)).toBe(0)
  })
})
