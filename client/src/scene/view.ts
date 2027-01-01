// The view's sums, with no renderer. Extents are in the camera's own units, as
// the house is seen from its home angle.

// About 33 degrees either side of the house's home angle: the paper copy's quarter turn.
export const TURN_LIMIT = 0.58
export const TURN_STEP = 0.3
const AT_LIMIT = 0.01

export type Extent = { minX: number; maxX: number; minY: number; maxY: number }
// leftClear: the cards' strip; rightClear: the details column, when one is open;
// bottomClear: a room's stepper.
export type Canvas = {
  width: number
  height: number
  leftClear: number
  rightClear?: number
  topClear?: number
  bottomClear?: number
}
export type View = { centreX: number; centreY: number; halfHeight: number }
// A square on the page, in pixels from the canvas's top left corner.
export type Slot = { left: number; top: number; width: number; height: number }

// Tilt is the camera's angle from straight down, as the paper copy limits it:
// from a steep view over the house to a little lower than home. Home is where
// VIEW_DIRECTION (14, 16.5, 14) points.
export const TILT_MOST_ABOVE = 0.6
export const TILT_MOST_LEVEL = 1.1
export const HOME_TILT = Math.atan2(Math.hypot(14, 14), 16.5)
export const TILT_STEP = 0.15

export function clampTilt(tilt: number): number {
  return Math.min(TILT_MOST_LEVEL, Math.max(TILT_MOST_ABOVE, tilt))
}

export function isAtTiltLimit(tilt: number): { above: boolean; level: boolean } {
  return { above: tilt <= TILT_MOST_ABOVE + AT_LIMIT, level: tilt >= TILT_MOST_LEVEL - AT_LIMIT }
}

export function clampTurn(turn: number): number {
  return Math.min(TURN_LIMIT, Math.max(-TURN_LIMIT, turn))
}

export function isAtLimit(turn: number): { left: boolean; right: boolean } {
  return { left: turn <= -TURN_LIMIT + AT_LIMIT, right: turn >= TURN_LIMIT - AT_LIMIT }
}

// Fits the whole house into the canvas less the cards' strip and any details
// column, however many rooms it has (the signed-off "Fit it all in").
export function viewFor(content: Extent, canvas: Canvas): View {
  const rightClear = canvas.rightClear ?? 0
  const topClear = canvas.topClear ?? 0
  const bottomClear = canvas.bottomClear ?? 0
  const usableWidth = Math.max(1, canvas.width - canvas.leftClear - rightClear)
  const usableHeight = Math.max(1, canvas.height - topClear - bottomClear)
  const usableAspect = usableWidth / usableHeight
  const contentHalfWidth = (content.maxX - content.minX) / 2
  const contentHalfHeight = (content.maxY - content.minY) / 2
  const usableHalfHeight = Math.max(contentHalfHeight, contentHalfWidth / usableAspect)
  const metresPerPixel = (usableHalfHeight * 2) / usableHeight
  return {
    centreX: (content.minX + content.maxX) / 2 - ((canvas.leftClear - rightClear) / 2) * metresPerPixel,
    centreY: (content.minY + content.maxY) / 2 + ((topClear - bottomClear) / 2) * metresPerPixel,
    halfHeight: (canvas.height / 2) * metresPerPixel,
  }
}

// The view that lays a piece of the world, `frame`, exactly on the slot.
export function viewForSlot(frame: Extent, slot: Slot, canvas: { width: number; height: number }): View {
  const metresPerPixel = (frame.maxX - frame.minX) / slot.width
  const fromMiddleX = slot.left + slot.width / 2 - canvas.width / 2
  const fromMiddleY = slot.top + slot.height / 2 - canvas.height / 2
  return {
    centreX: (frame.minX + frame.maxX) / 2 - fromMiddleX * metresPerPixel,
    centreY: (frame.minY + frame.maxY) / 2 + fromMiddleY * metresPerPixel,
    halfHeight: (canvas.height / 2) * metresPerPixel,
  }
}
