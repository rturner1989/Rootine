import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTween, ENTER, easeCurve } from '../../src/scene/motion'
import { EASE } from '../../src/utils/motion'

afterEach(() => vi.restoreAllMocks())

describe('easeCurve', () => {
  it('starts at 0, ends at 1, and follows the token curves', () => {
    expect(ENTER(0)).toBe(0)
    expect(ENTER(1)).toBe(1)
    // The enter curve is ahead of a straight line, the exit curve behind it.
    expect(ENTER(0.5)).toBeGreaterThan(0.75)
    expect(easeCurve(EASE.exit)(0.5)).toBeLessThan(0.25)
    expect(easeCurve([0, 0, 1, 1])(0.3)).toBeCloseTo(0.3, 3)
    expect(easeCurve(EASE.enter)(0.5)).toBeCloseTo(ENTER(0.5), 6)
  })
})

describe('createTween', () => {
  it('moves over its duration, says when it is still moving, and ends exactly on its target', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const tween = createTween(0)
    tween.to(10, 0.5)

    now = 1250
    expect(tween.step(now)).toBe(true)
    expect(tween.value).toBeGreaterThan(5)
    expect(tween.value).toBeLessThan(10)

    now = 1500
    expect(tween.step(now)).toBe(false)
    expect(tween.value).toBe(10)
    expect(tween.step(1600)).toBe(false)
  })

  it('snaps at once, and ignores a move to where it is already going', () => {
    const tween = createTween(3)
    tween.snap(7)
    expect(tween.value).toBe(7)
    expect(tween.step(performance.now())).toBe(false)

    tween.to(7, 1)
    expect(tween.step(performance.now() + 10)).toBe(false)
  })
})
