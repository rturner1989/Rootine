import { describe, expect, it } from 'vitest'
import {
  asksForHouse,
  detailsTextWidth,
  HOUSE_VIEW,
  judgeView,
  readView,
  viewSearch,
} from '../../../src/utils/house/view'
import { plantRecord } from '../../helpers/records'

function search(query: string) {
  return new URLSearchParams(query)
}

describe('asksForHouse', () => {
  it('is only the address that names the house', () => {
    expect(asksForHouse(search('view=house&plant_id=3'))).toBe(true)
    expect(asksForHouse(search(''))).toBe(false)
    expect(asksForHouse(search('view=list'))).toBe(false)
  })
})

describe('readView', () => {
  it.each([
    ['', HOUSE_VIEW],
    ['plant_id=3', { kind: 'plant', plantId: 3 }],
    ['plant_id=abc', HOUSE_VIEW],
    ['more=space-7', HOUSE_VIEW],
  ])('reads "%s"', (query, view) => {
    expect(readView(search(query))).toEqual(view)
  })
})

describe('viewSearch', () => {
  it('drops space_id and keeps the rest', () => {
    const next = viewSearch(search('view=house&space_id=4'), { kind: 'plant', plantId: 9 })

    expect(next.toString()).toBe('view=house&plant_id=9')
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
  const plants = [plantRecord({ id: 12 })]

  it('keeps a plant that is the person’s, and sends an unknown one to the house', () => {
    expect(judgeView({ kind: 'plant', plantId: 12 }, plants)).toEqual({ kind: 'plant', plantId: 12 })
    expect(judgeView({ kind: 'plant', plantId: 999 }, plants)).toEqual(HOUSE_VIEW)
  })

  it('keeps the house', () => {
    expect(judgeView(HOUSE_VIEW, [])).toEqual(HOUSE_VIEW)
  })
})

describe('detailsTextWidth', () => {
  it('is the column\u2019s 54% less the gap before the words, and never below nothing', () => {
    expect(detailsTextWidth(1000)).toBe(228)
    expect(detailsTextWidth(400)).toBe(0)
  })
})
