import { describe, expect, it } from 'vitest'
import {
  isHomePath,
  movedAddress,
  pagePath,
  plantAddress,
  roomAddress,
  roomIdIn,
  roomPlantAddress,
  summaryAddress,
  summaryPlantIdIn,
} from '../../src/utils/address'

describe('the addresses', () => {
  it('name the room, the plant, or the plant under its room', () => {
    expect(roomAddress(3)).toBe('/spaces/3')
    expect(plantAddress(7)).toBe('/plants/7')
    expect(roomPlantAddress(3, 7)).toBe('/spaces/3/plants/7')
    expect(summaryAddress(7)).toBe('/plants/7/summary')
  })

  it('keep an id from an old link inside its own piece of the path', () => {
    expect(roomAddress('3/../me?x')).toBe('/spaces/3%2F..%2Fme%3Fx')
  })
})

// room, plant: the ids read from it. page: what the layout treats as one page.
describe.each([
  { path: '/', isHome: true, room: null, plant: null, page: '/' },
  { path: '/spaces/3', isHome: true, room: 3, plant: null, page: '/' },
  { path: '/spaces/3/', isHome: true, room: 3, plant: null, page: '/' },
  { path: '/spaces/kitchen', isHome: true, room: null, plant: null, page: '/' },
  { path: '/plants/7/summary', isHome: true, room: null, plant: 7, page: '/' },
  { path: '/plants/fern/summary', isHome: true, room: null, plant: null, page: '/' },
  { path: '/plants/7', isHome: false, room: null, plant: null, page: '/plants/7' },
  { path: '/spaces/3/plants/7', isHome: false, room: null, plant: null, page: '/plants/7' },
  { path: '/spaces', isHome: false, room: null, plant: null, page: '/spaces' },
  { path: '/journal', isHome: false, room: null, plant: null, page: '/journal' },
])('$path', ({ path, isHome, room, plant, page }) => {
  it(`is ${isHome ? '' : 'not '}Home's, on the page ${page}`, () => {
    expect(isHomePath(path)).toBe(isHome)
    expect(pagePath(path)).toBe(page)
    expect(roomIdIn(path)).toBe(room)
    expect(summaryPlantIdIn(path)).toBe(plant)
  })
})

describe('movedAddress', () => {
  const moved = (pathname: string, query: string) => movedAddress(pathname, new URLSearchParams(query))

  it.each([
    ['space_id=3', '/spaces/3', ''],
    ['plant_id=7', '/plants/7/summary', ''],
    ['view=simple&space_id=3', '/spaces/3', 'view=simple'],
    ['space_id=3&plant_id=7', '/plants/7/summary', ''],
    ['space_id=3&plant_id=fern', '/spaces/3', ''],
    ['plant_id=..', '/', ''],
    ['view=simple&space_id=', '/', 'view=simple'],
  ])('sends /?%s on, keeping the rest of the query', (query, pathname, search) => {
    expect(moved('/', query)).toEqual({ pathname, search })
  })

  it('only drops an old id that names nothing, where the path names something', () => {
    expect(moved('/spaces/3', 'plant_id=fern')).toEqual({ pathname: '/spaces/3', search: '' })
    expect(moved('/plants/7/summary', 'space_id=')).toEqual({ pathname: '/plants/7/summary', search: '' })
  })

  it.each([
    ['/', ''],
    ['/', 'view=simple'],
    ['/journal', 'plant_id=7'],
  ])('leaves %s?%s alone', (pathname, query) => {
    expect(moved(pathname, query)).toBeNull()
  })
})
