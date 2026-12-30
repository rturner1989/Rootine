import { DirectionalLight, HemisphereLight, Mesh, PlaneGeometry, ShadowMaterial, Vector3 } from 'three'
import { COLOURS } from './colours'

const SKY_STRENGTH = 2.1
const SUN_STRENGTH = 1.45
const GROUND_SHADOW = 0.13

// The house's camera angle, shared by the house and its pictures.
export const VIEW_DIRECTION = new Vector3(14, 16.5, 14)

// Over the viewer's shoulder, where the house puts the sun before it is turned.
export const SUN_DIRECTION = [0.4, 1, 0.64] as const

export function createSunnyLight(): { sky: HemisphereLight; sun: DirectionalLight } {
  const sky = new HemisphereLight(COLOURS.lightSky, COLOURS.lightGround, SKY_STRENGTH)
  const sun = new DirectionalLight(COLOURS.lightSun, SUN_STRENGTH)
  sun.position.set(...SUN_DIRECTION)
  return { sky, sun }
}

export function castShadows(sun: DirectionalLight): void {
  sun.castShadow = true
  sun.shadow.radius = 1.5
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.03
}

// The sun stands over the viewer's shoulder, so it turns with the view. `reach`
// is how far from the centre, in metres, its shadows are drawn.
export function aimSunAt(sun: DirectionalLight, centre: Vector3, reach: number, turn = 0): void {
  const towardSun = new Vector3(...SUN_DIRECTION).applyAxisAngle(new Vector3(0, 1, 0), turn)
  sun.position.copy(centre).add(towardSun.setLength(reach * 1.6))
  sun.target.position.copy(centre)
  sun.target.updateMatrixWorld()
  const shadow = sun.shadow.camera
  shadow.left = -reach
  shadow.right = reach
  shadow.top = reach
  shadow.bottom = -reach
  shadow.near = 1
  shadow.far = reach * 4
  shadow.updateProjectionMatrix()
}

// The page itself: nothing shows of it but the shadows falling on it.
// setShadow: how strongly, 0 to 1 of its usual.
export function createGround(): { mesh: Mesh; setShadow: (share: number) => void; dispose: () => void } {
  const geometry = new PlaneGeometry(400, 400)
  const material = new ShadowMaterial({ opacity: GROUND_SHADOW })
  const mesh = new Mesh(geometry, material)
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  return {
    mesh,
    setShadow: (share) => {
      material.opacity = GROUND_SHADOW * share
    },
    dispose: () => {
      geometry.dispose()
      material.dispose()
    },
  }
}
