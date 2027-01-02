import { describe, expect, it } from 'vitest'
import {
  detailsTextWidth,
  FROM_HOUSE,
  HOUSE_VIEW,
  isFromHouse,
  judgeView,
  readView,
  viewKey,
  viewPath,
  viewsMatch,
} from '../../../src/utils/house/view'
import { plantRecord } from '../../helpers/records'

describe('readView', () => {
  it.each([
    ['/', HOUSE_VIEW],
    ['/plants/3/summary', { kind: 'plant', plantId: 3 }],
    ['/plants/abc/summary', HOUSE_VIEW],
    ['/spaces/7', { kind: 'room', roomId: 7 }],
    ['/spaces/abc', HOUSE_VIEW],
    ['/spaces/-7', HOUSE_VIEW],
    ['/plants/3', HOUSE_VIEW],
    ['/spaces/7/plants/3', HOUSE_VIEW],
  ])('reads %s', (pathname, view) => {
    expect(readView(pathname)).toEqual(view)
  })
})

describe('viewPath', () => {
  it.each([
    HOUSE_VIEW,
    { kind: 'plant', plantId: 9 },
    { kind: 'room', roomId: 4 },
  ] as const)('writes %o so that it reads the same', (view) => {
    expect(readView(viewPath(view))).toEqual(view)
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
