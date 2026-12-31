import { describe, expect, it } from 'vitest'
import { isOffCanvas, paintOrder, stackCallouts } from '../../src/scene/labels'

describe('stackCallouts', () => {
  it('keeps the lowest callout in place and moves an overlapping one up above it', () => {
    const stacked = stackCallouts(
      [
        { id: 1, x: 100, y: 200, width: 80 },
        { id: 2, x: 120, y: 195, width: 80 },
        { id: 3, x: 400, y: 198, width: 80 },
      ],
      27,
    )
    expect(stacked.get(1)).toBe(200)
    expect(stacked.get(2)).toBe(173)
    expect(stacked.get(3)).toBe(198)
  })

  it('stacks across rooms as well as within one, so none ever covers another', () => {
    const points = Array.from({ length: 5 }, (_, index) => ({ id: index, x: 100 + index * 5, y: 300, width: 100 }))
    const heights = [...stackCallouts(points, 27).values()].sort((first, second) => first - second)
    for (let index = 1; index < heights.length; index++)
      expect(heights[index] - heights[index - 1]).toBeGreaterThanOrEqual(27)
  })
})

describe('paintOrder', () => {
  it('paints the highest callout first, so a stem falls behind the ones below it', () => {
    const order = paintOrder(
      new Map([
        [1, 200],
        [2, 146],
        [3, 173],
      ]),
    )
    expect([...order].sort(([, first], [, second]) => first - second).map(([id]) => id)).toEqual([2, 3, 1])
  })
})

describe('isOffCanvas', () => {
  const canvas = { leftClear: 300, top: -48, width: 1000, height: 600 }

  it('counts the strip under the cards as off, and lets a label stand a little above the top', () => {
    expect(isOffCanvas(200, 100, canvas)).toBe(true)
    expect(isOffCanvas(500, -20, canvas)).toBe(false)
    expect(isOffCanvas(500, -60, canvas)).toBe(true)
    expect(isOffCanvas(500, 700, canvas)).toBe(true)
  })
})
