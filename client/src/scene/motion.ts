import { EASE } from '../utils/motion'

// Every timed move in the scene runs here, on the app's motion tokens: a
// duration from DURATION and a curve worked out from EASE's four numbers. A
// tween has an end, which is when the stage stops drawing. Motion that follows
// the hand (a drag) is not timed: its rates are named in HAND.

type Bezier = readonly [number, number, number, number]

// Solves a CSS cubic-bezier(x1, y1, x2, y2) for y at a given x, as the browser does.
export function easeCurve([x1, y1, x2, y2]: Bezier): (progress: number) => number {
  const sample = (start: number, end: number, at: number) =>
    3 * start * at * (1 - at) ** 2 + 3 * end * at ** 2 * (1 - at) + at ** 3
  const slope = (start: number, end: number, at: number) =>
    3 * start * (1 - at) ** 2 + 6 * (end - start) * at * (1 - at) + 3 * (1 - end) * at ** 2

  return (progress) => {
    if (progress <= 0) return 0
    if (progress >= 1) return 1

    let at = progress
    for (let round = 0; round < 8; round++) {
      const error = sample(x1, x2, at) - progress
      const gradient = slope(x1, x2, at)
      if (Math.abs(error) < 1e-6 || gradient === 0) break

      at -= error / gradient
    }
    return sample(y1, y2, Math.min(1, Math.max(0, at)))
  }
}

export const ENTER = easeCurve(EASE.enter)
export const EXIT = easeCurve(EASE.exit)

// step moves to where the tween is at `now`, and says whether it is still moving.
export type Tween = {
  readonly value: number
  readonly target: number
  to: (target: number, seconds: number, curve?: (progress: number) => number) => void
  snap: (target: number) => void
  step: (now: number) => boolean
}

export function createTween(start: number): Tween {
  let value = start
  let from = start
  let target = start
  let startedAt = 0
  let length = 0
  let curve = ENTER

  return {
    get value() {
      return value
    },
    get target() {
      return target
    },
    to(next, seconds, nextCurve = ENTER) {
      if (next === target) return

      from = value
      target = next
      startedAt = performance.now()
      length = seconds * 1000
      curve = nextCurve
    },
    snap(next) {
      value = next
      from = next
      target = next
      length = 0
    },
    step(now) {
      if (value === target) return false
      if (length === 0) {
        value = target
        return false
      }

      const progress = Math.min(1, (now - startedAt) / length)
      value = from + (target - from) * curve(progress)
      if (progress >= 1) value = target
      return value !== target
    },
  }
}

// Follows the hand rather than a clock: how far a drag of one pixel turns the
// house (across) or tilts it (up and down).
export const HAND = {
  turnRadiansPerPixel: 0.006,
  tiltRadiansPerPixel: 0.006,
}
