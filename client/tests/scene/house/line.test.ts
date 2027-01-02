import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import {
  betweenPlaces,
  inSight,
  LIST_STEP,
  type Line,
  listedCorner,
  placeOnLine,
  separation,
} from '../../../src/scene/house/line'

describe('separation', () => {
  it('goes from together to apart, easing at both ends', () => {
    expect([0, 0.5, 1].map(separation)).toEqual([0, 0.5, 1])
    expect(separation(0.1)).toBeLessThan(0.1)
    expect(separation(0.9)).toBeGreaterThan(0.9)
  })
})

describe('listedCorner', () => {
  const opened = new Vector3(4, 0, 8)

  it('keeps the opened room where it is, and lines the others up through it, toward the viewer', () => {
    expect(listedCorner(opened, 0, LIST_STEP)).toEqual(opened)
    expect(listedCorner(opened, 2, 10)).toEqual(new Vector3(24, 0, 28))
    expect(listedCorner(opened, -1, 10)).toEqual(new Vector3(-6, 0, -2))
  })

  it('leaves the corner it was given alone', () => {
    listedCorner(opened, 1, 10)
    expect(opened).toEqual(new Vector3(4, 0, 8))
  })
})

describe('placeOnLine', () => {
  const line: Line = new Map([
    [1, 0],
    [2, 1],
  ])

  it.each([
    ['keeps the place a room already has', 1, 0.4, 1, 0],
    ['gives the next free place ahead of the camera', 3, 0.4, 1, 2],
    ['and behind it, going back', 3, 0.4, -1, -1],
    ['one place along, from a room the camera stands on', 3, 1, 1, 2],
  ] as const)('%s', (_case, roomId, camera, direction, place) => {
    expect(placeOnLine(line, roomId, camera, direction)).toBe(place)
  })
})

describe('inSight', () => {
  it('keeps the rooms the camera passes, and lets go of the rest', () => {
    const line: Line = new Map([
      [1, 0],
      [2, 1],
      [3, 2],
      [4, 3],
    ])
    expect([...inSight(line, 1.5, 3).keys()]).toEqual([2, 3, 4])
    expect([...inSight(line, 1, 1).keys()]).toEqual([2])
  })
})

describe('betweenPlaces', () => {
  it('is nothing on a place and half at the middle, either way from the anchor', () => {
    expect([0, 1, 0.25, 0.5, -0.75].map(betweenPlaces)).toEqual([0, 0, 0.25, 0.5, 0.25])
  })
})
