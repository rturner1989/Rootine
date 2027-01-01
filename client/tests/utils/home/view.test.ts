import { describe, expect, it } from 'vitest'
import { homeShows, listForNow, withoutPlace, withoutView } from '../../../src/utils/home/view'

const search = (view?: string) => new URLSearchParams(view ? { view } : {})

describe('homeShows', () => {
  it.each([
    ['house', null, undefined, 'house', null],
    ['house', null, 'simple', 'simple', 'asked'],
    ['house', 'no-3d', undefined, 'simple', 'no-3d'],
    ['house', 'not-loaded', undefined, 'simple', 'not-loaded'],
    ['house', 'lost', 'simple', 'simple', 'lost'],
    ['simple', null, undefined, 'simple', null],
    ['simple', 'no-3d', 'simple', 'simple', null],
    ['house', null, 'house', 'house', null],
    ['simple', null, 'house', 'simple', null],
  ] as const)('with %s saved, failure %s and view=%s, shows %s for the reason %s', (saved, failure, asked, view, standIn) => {
    expect(homeShows({ saved, failure, search: search(asked) })).toEqual({ view, standIn })
  })
})

describe('withoutView', () => {
  it('drops only the ask for the list, and leaves the search it was given alone', () => {
    const current = new URLSearchParams('view=simple&plant_id=9')

    expect(withoutView(current)).toBe('plant_id=9')
    expect(current.has('view')).toBe(true)
  })
})

describe('listForNow', () => {
  it('asks for the list, at the room that is open', () => {
    expect(listForNow({ kind: 'room', roomId: 4 })).toBe('/?view=simple&space_id=4')
    expect(listForNow({ kind: 'house' })).toBe('/?view=simple')
    expect(listForNow({ kind: 'plant', plantId: 4 })).toBe('/?view=simple')
  })
})

describe('withoutPlace', () => {
  it('drops the ask for the list and the room, and keeps the rest', () => {
    const current = new URLSearchParams('view=simple&space_id=4&other=1')

    expect(withoutPlace(current)).toBe('other=1')
    expect(current.has('space_id')).toBe(true)
  })
})
