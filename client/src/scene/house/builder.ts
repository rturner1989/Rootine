import {
  Box3,
  type BufferGeometry,
  Group,
  LineSegments,
  type Material,
  Mesh,
  type Object3D,
  PointLight,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { HouseRoom } from '../../utils/house'
import { createPlantMaterials } from '../materials'
import { postureFor } from '../plant/posture'
import { createPlant, type PlantModel } from '../plant/shapes'
import { createHouseMaterials } from './materials'
import { planHouse } from './plan'

// Turns rooms into the model, with no renderer, so it runs in tests. Each room
// is drawn as two pieces for its still parts (one mesh, a group per material,
// and one object for its cut edges) and two for its walls, which the room level
// later moves on their own. Each plant is a pot and its leaves.

const WALL_TOP = 2.6
const BELOW_FLOOR = -0.2
// A plant on a shelf may hang its vines this far, and no further.
const MOST_HANG = 0.5

type DrawnPlant = { model: PlantModel; postureKey: string }

// update's 'replan' means the rooms, a room's kind or who stands where changed:
// build a new model. 'postures' and 'unchanged' were done in place.
export type HouseModel = {
  object: Group
  bounds: Box3
  update: (rooms: HouseRoom[]) => 'unchanged' | 'postures' | 'replan'
  dispose: () => void
}

function planKey(rooms: HouseRoom[]): string {
  return JSON.stringify(
    rooms.map((room) => [room.id, room.kind, room.outdoor, room.plants.map((plant) => [plant.id, plant.look.shape])]),
  )
}

function postureKey(look: HouseRoom['plants'][number]['look']): string {
  return `${look.healthState}:${look.personality}`
}

// Every geometry merged must carry the same attributes, indexed or not alike.
function normalised(geometry: BufferGeometry, mesh: Object3D): BufferGeometry {
  const placed = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(mesh.matrixWorld)
  for (const name of Object.keys(placed.attributes)) {
    if (!['position', 'normal', 'uv'].includes(name)) placed.deleteAttribute(name)
  }
  if (!placed.getAttribute('normal')) placed.computeVertexNormals()
  return placed
}

// Merges every mesh under `root` into one mesh with a group per material, and
// their cut edges into one line object. Lamps come out as lights where they stood.
function merged(root: Object3D): { pieces: Object3D[]; lights: PointLight[] } {
  root.updateMatrixWorld(true)
  const byMaterial = new Map<Material, BufferGeometry[]>()
  const edges: BufferGeometry[] = []
  let edgeMaterial: Material | null = null
  const lights: PointLight[] = []
  root.traverse((child) => {
    if (child instanceof PointLight) {
      const light = new PointLight(child.color, child.intensity, child.distance, child.decay)
      light.position.copy(child.getWorldPosition(new Vector3()))
      lights.push(light)
    }
    if (!(child instanceof Mesh)) return

    const material = child.material as Material
    const list = byMaterial.get(material) ?? []
    list.push(normalised(child.geometry, child))
    byMaterial.set(material, list)
    const cutEdges = child.userData.cutEdges as BufferGeometry | undefined
    if (cutEdges) {
      edges.push(cutEdges.clone().applyMatrix4(child.matrixWorld))
      edgeMaterial = child.userData.cutEdgeMaterial as Material
      cutEdges.dispose()
    }
    child.geometry.dispose()
  })

  const pieces: Object3D[] = []
  const materials = [...byMaterial.keys()]
  if (materials.length > 0) {
    const perMaterial = materials.map((material) => {
      const list = byMaterial.get(material) ?? []
      const one = mergeGeometries(list)
      for (const geometry of list) geometry.dispose()
      return one
    })
    const mesh = new Mesh(mergeGeometries(perMaterial, true), materials)
    for (const geometry of perMaterial) geometry.dispose()
    mesh.castShadow = true
    mesh.receiveShadow = true
    pieces.push(mesh)
  }
  if (edges.length > 0 && edgeMaterial) {
    const lines = new LineSegments(mergeGeometries(edges), edgeMaterial)
    for (const geometry of edges) geometry.dispose()
    lines.raycast = () => {}
    pieces.push(lines)
  }
  return { pieces, lights }
}

export function buildHouse(rooms: HouseRoom[]): HouseModel {
  const house = createHouseMaterials()
  const plantPaint = createPlantMaterials()
  const object = new Group()
  const plan = planHouse(rooms, house.materials)
  const plants = new Map<number, DrawnPlant>()

  for (const planned of plan.rooms) {
    const parts = merged(planned.parts)
    const walls = merged(planned.walls)
    object.add(...parts.pieces, ...walls.pieces, ...parts.lights)
    planned.room.plants.forEach((plant, index) => {
      const spot = planned.places[index]
      const model = createPlant(plant.look.shape, plantPaint.materials, {
        height: spot.leafHeight,
        hang: Math.min(spot.y, MOST_HANG),
      })
      model.setPosture(postureFor(plant.look.healthState, plant.look.personality))
      model.object.position.set(spot.x, spot.y, spot.z)
      model.object.scale.setScalar(spot.scale)
      object.add(model.object)
      plants.set(plant.id, { model, postureKey: postureKey(plant.look) })
    })
  }

  const drawnKey = planKey(rooms)
  const bounds = new Box3(new Vector3(0, BELOW_FLOOR, 0), new Vector3(plan.width, WALL_TOP, plan.depth))

  function update(next: HouseRoom[]): 'unchanged' | 'postures' | 'replan' {
    if (planKey(next) !== drawnKey) return 'replan'

    let changed = false
    for (const plant of next.flatMap((room) => room.plants)) {
      const drawn = plants.get(plant.id)
      const key = postureKey(plant.look)
      if (!drawn || drawn.postureKey === key) continue

      drawn.model.setPosture(postureFor(plant.look.healthState, plant.look.personality))
      drawn.postureKey = key
      changed = true
    }
    return changed ? 'postures' : 'unchanged'
  }

  function dispose() {
    for (const { model } of plants.values()) model.dispose()
    object.traverse((child) => {
      if (child instanceof Mesh || child instanceof LineSegments) child.geometry.dispose()
    })
    house.dispose()
    plantPaint.dispose()
  }

  return { object, bounds, update, dispose }
}
