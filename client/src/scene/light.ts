import { DirectionalLight, HemisphereLight } from 'three'
import { COLOURS } from './colours'

const SKY_STRENGTH = 2.1
const SUN_STRENGTH = 1.45

// Over the viewer's shoulder, where the house puts the sun before it is turned.
export const SUN_DIRECTION = [0.4, 1, 0.64] as const

export function createSunnyLight(): { sky: HemisphereLight; sun: DirectionalLight } {
  const sky = new HemisphereLight(COLOURS.lightSky, COLOURS.lightGround, SKY_STRENGTH)
  const sun = new DirectionalLight(COLOURS.lightSun, SUN_STRENGTH)
  sun.position.set(...SUN_DIRECTION)
  return { sky, sun }
}
