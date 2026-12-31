import { describe, expect, it } from 'vitest'
import {
  clampTilt,
  clampTurn,
  HOME_TILT,
  isAtLimit,
  isAtTiltLimit,
  TILT_MOST_ABOVE,
  TILT_MOST_LEVEL,
  TURN_LIMIT,
  viewFor,
  viewForSlot,
} from '../../src/scene/view'

describe('turn and tilt limits', () => {
  it('clamps the turn about 33 degrees either side and says when it is at a limit', () => {
    expect(clampTurn(2)).toBe(TURN_LIMIT)
    expect(clampTurn(-2)).toBe(-TURN_LIMIT)
    expect(isAtLimit(TURN_LIMIT)).toEqual({ left: false, right: true })
    expect(isAtLimit(0)).toEqual({ left: false, right: false })
  })

  it('tilts between the paper copy limits, with home in between', () => {
    expect(clampTilt(0)).toBe(TILT_MOST_ABOVE)
    expect(clampTilt(2)).toBe(TILT_MOST_LEVEL)
    expect(HOME_TILT).toBeGreaterThan(TILT_MOST_ABOVE)
    expect(HOME_TILT).toBeLessThan(TILT_MOST_LEVEL)
    expect(isAtTiltLimit(TILT_MOST_ABOVE)).toEqual({ above: true, level: false })
  })
})

describe('viewFor', () => {
  const house = { minX: -5, maxX: 5, minY: -2, maxY: 2 }

  it('fits the whole house, however wide, into the canvas less the cards', () => {
    const wide = viewFor({ minX: -20, maxX: 20, minY: -2, maxY: 2 }, { width: 1000, height: 500, leftClear: 0 })
    expect(wide.halfHeight * 2 * (1000 / 500)).toBeCloseTo(40)

    const tall = viewFor(house, { width: 1000, height: 100, leftClear: 0 })
    expect(tall.halfHeight).toBe(2)
  })

  it('fits the house in the canvas under the title, and lowers it by half the title', () => {
    const underTitle = viewFor(house, { width: 1000, height: 500, leftClear: 0, topClear: 100 })
    expect(underTitle.halfHeight).toBeCloseTo(2.5)
    expect(underTitle.centreY).toBeCloseTo(0.5)
  })

  it('moves the house right of the cards by half their width', () => {
    const open = viewFor(house, { width: 1000, height: 500, leftClear: 0 })
    const covered = viewFor(house, { width: 1000, height: 500, leftClear: 400 })
    expect(open.centreX).toBe(0)
    expect(covered.centreX).toBeLessThan(0)
  })
})

describe('viewForSlot', () => {
  it("lays the frame's corners on the slot's", () => {
    const frame = { minX: -3, maxX: 3, minY: -3, maxY: 3 }
    const slot = { left: 120, top: 80, width: 300, height: 300 }
    const canvas = { width: 1000, height: 600 }
    const view = viewForSlot(frame, slot, canvas)
    const pixelsPerMetre = canvas.height / (view.halfHeight * 2)
    const onPage = (x: number, y: number) => ({
      x: canvas.width / 2 + (x - view.centreX) * pixelsPerMetre,
      y: canvas.height / 2 - (y - view.centreY) * pixelsPerMetre,
    })

    const topLeft = onPage(frame.minX, frame.maxY)
    const bottomRight = onPage(frame.maxX, frame.minY)
    expect(topLeft.x).toBeCloseTo(120)
    expect(topLeft.y).toBeCloseTo(80)
    expect(bottomRight.x).toBeCloseTo(420)
    expect(bottomRight.y).toBeCloseTo(380)
  })
})
