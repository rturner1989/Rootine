import { MathUtils, type Vector3 } from 'three'

// The house taken apart, as in the 3D test: the opened room stays where it is,
// and the others stand in a line through it toward the viewer, in house order.
//
//        first
//           opened      each `step` further along x and z
//              next
//                 last
export const LIST_STEP = 9.2
// Opening, the room's walls start to rise once its neighbours are this far gone.
export const ROOMS_CLEAR_AT = 0.85
// Leaving, its neighbours start back once the walls are this low.
export const WALLS_LOW_AT = 0.5

export function separation(apart: number): number {
  return MathUtils.smoothstep(apart, 0, 1)
}

// The corner of the room standing so many places after the opened one (or before, below 0).
export function listedCorner(opened: Vector3, stepsAlong: number, step: number): Vector3 {
  const along = stepsAlong * step
  const corner = opened.clone()
  corner.x += along
  corner.z += along
  return corner
}
