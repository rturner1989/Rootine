import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { LIST_STEP, listedCorner, separation } from '../../../src/scene/house/list'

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
