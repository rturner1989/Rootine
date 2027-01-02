import { MathUtils, type Vector3 } from 'three'
import type { Direction } from '../../utils/house/stepping'

// The house taken apart, as in the 3D test: one room, the anchor, stays where it
// is, and the others stand in a line through it toward the viewer, in house order.
//
//        -1
//           0  the anchor      each `step` further along x and z
//              1
//                 2
//
// Going from one room to another the camera moves along the line. Once the rooms
// are apart only the ones it passes are drawn, so the room arriving is given the
// next place, however far off it is in the house.
export const LIST_STEP = 9.2
// Opening, the room's walls start to rise once its neighbours are this far gone.
export const ROOMS_CLEAR_AT = 0.85
// Leaving, its neighbours start back once the walls are this low.
export const WALLS_LOW_AT = 0.5

// The rooms drawn while apart, and the place each one has.
export type Line = Map<number, number>

export function separation(apart: number): number {
  return MathUtils.smoothstep(apart, 0, 1)
}

// The corner of the room standing so many places after the anchor (or before, below 0).
export function listedCorner(anchor: Vector3, place: number, step: number): Vector3 {
  const along = place * step
  const corner = anchor.clone()
  corner.x += along
  corner.z += along
  return corner
}

// The place a room has on the line, or the first free one that way from the camera.
export function placeOnLine(line: Line, roomId: number, camera: number, direction: Direction): number {
  const held = line.get(roomId)
  if (held !== undefined) return held

  const taken = new Set(line.values())
  let place = direction === 1 ? Math.floor(camera) + 1 : Math.ceil(camera) - 1
  while (taken.has(place)) place += direction
  return place
}

// The line less the rooms the camera will not pass on its way to a place.
export function inSight(line: Line, camera: number, towards: number): Line {
  const first = Math.min(camera, towards) - 1
  const last = Math.max(camera, towards) + 1
  return new Map([...line].filter(([, place]) => place > first && place < last))
}

// How far the camera is from the nearest room's own place: 0 on one, 0.5 half way.
export function betweenPlaces(camera: number): number {
  return Math.abs(camera - Math.round(camera))
}
