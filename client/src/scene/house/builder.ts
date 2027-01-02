import {
  Box3,
  type BufferGeometry,
  Group,
  LineSegments,
  type Material,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  PointLight,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { HousePlant } from '../../utils/house/rooms'
import { setDrawn } from '../layers'
import { createPlantMaterials } from '../materials'
import { type Posture, postureFor } from '../plant/posture'
import { createPlant, type PlantModel } from '../plant/shapes'
import { createHouseMaterials } from './materials'
import { planHouse, plotCell, RAISED_TRAVEL, type RoomToBuild } from './plan'
import { createPlot, type Plot } from './plot'
import type { Place } from './rooms'

// Turns rooms into the model, with no renderer, so it runs in tests. Each room
// is drawn as two pieces for its still parts (one mesh, a group per material,
// and one object for its cut edges), two for its walls and at most two for what
// raises them when it is opened. Each plant is a pot and its leaves.

const WALL_TOP = 2.6
const BELOW_FLOOR = -0.2
// A plant on a shelf may hang its vines this far, and no further.
const MOST_HANG = 0.5
// The pot's height (shapes.ts), and how far above a plant's leaves its label sits.
const POT_HEIGHT = 0.28
const HERO_HEIGHT = 3.1
const LABEL_LIFT = 0.1
// A plant arriving or leaving is never scaled to nothing, which three.js can't invert.
const GROWN_FROM = 0.001

// easing is set while the plant eases from one posture to another; arriving
// while it grows into its spot. spot is its place in its room, kept while other
// plants come and go.
type DrawnPlant = {
  model: PlantModel
  postureKey: string
  posture: Posture
  easing: { from: Posture; to: Posture } | null
  arriving: boolean
  roomId: number
  spot: number
  shape: HousePlant['look']['shape']
}

// What the stage needs of a room to light it, outline it, move it and place its
// label. raised stands beside group, not in it: under the floor and left out
// until the room is opened, so what reads the whole room (its outline, its box,
// its fading in) never meets it.
export type BuiltRoom = {
  group: Group
  raised: Group
  lamps: { light: PointLight; full: number }[]
  shade: MeshStandardMaterial
  corner: Vector3
}

// What the stage needs of a plant to pick it and place its labels: the point
// just above its leaves, and the foot of its pot, in the house's own space.
// heroScale draws the plant HERO_HEIGHT tall when it is brought forward, whatever its size in the room.
export type BuiltPlant = {
  object: Object3D
  top: Vector3
  base: Vector3
  scale: number
  heroScale: number
  roomId: number
}

// fits: the rooms are the ones this model was planned for, so update will do.
// update's 'replan' means the rooms, a room's kind or who stands where changed:
// build a new model. 'postures' and 'unchanged' were done in place.
// pose(progress) draws every easing plant at that share of the way, 0 to 1;
// dry leaves, the shoot and a dropped piece switch only at the end.
export type HouseModel = {
  object: Group
  bounds: Box3
  rooms: Map<number, BuiltRoom>
  plants: Map<number, BuiltPlant>
  plot: Plot
  materials: Material[]
  fits: (rooms: RoomToBuild[]) => boolean
  update: (rooms: RoomToBuild[]) => 'unchanged' | 'postures' | 'replan'
  pose: (progress: number) => void
  dispose: () => void
}

// Only the rooms decide the plan. Plants come and go in their rooms' spots, so
// watering one away never redraws the house.
function planKey(rooms: RoomToBuild[]): string {
  return JSON.stringify(rooms.map((room) => [room.id, room.kind, room.outdoor]))
}

function postureKey(look: RoomToBuild['plants'][number]['look']): string {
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
export function merged(root: Object3D): { pieces: Object3D[]; lights: PointLight[] } {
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

// Each room's lamp shade gets a material of its own, so one room's lamps can go
// out while the others stay lit.
function ownShade(pieces: Object3D[], shared: MeshStandardMaterial): MeshStandardMaterial {
  const shade = shared.clone()
  for (const piece of pieces) {
    if (piece instanceof Mesh && Array.isArray(piece.material)) {
      piece.material = piece.material.map((material: Material) => (material === shared ? shade : material))
    }
  }
  return shade
}

function between(from: Posture, to: Posture, progress: number): Posture {
  if (progress >= 1) return to

  const blend = (start: number, end: number) => start + (end - start) * progress
  return { ...from, droop: blend(from.droop, to.droop), lean: blend(from.lean, to.lean) }
}

export function buildHouse(rooms: RoomToBuild[]): HouseModel {
  const house = createHouseMaterials()
  const plantPaint = createPlantMaterials()
  const object = new Group()
  const plan = planHouse(rooms, house.materials)
  const drawnPlants = new Map<number, DrawnPlant>()
  const leavingPlants: DrawnPlant[] = []
  const builtRooms = new Map<number, BuiltRoom>()
  const builtPlants = new Map<number, BuiltPlant>()
  const placesOf = new Map<number, Place[]>()

  function placePlant(roomId: number, plant: HousePlant, spot: number, isArriving: boolean) {
    const place = placesOf.get(roomId)?.[spot]
    const room = builtRooms.get(roomId)
    if (!place || !room) return

    const posture = postureFor(plant.look.healthState, plant.look.personality)
    const model = createPlant(plant.look.shape, plantPaint.materials, {
      height: place.leafHeight,
      hang: Math.min(place.y, MOST_HANG),
    })
    model.setPosture(posture)
    model.object.position.set(place.x, place.y, place.z)
    model.object.scale.setScalar(isArriving ? GROWN_FROM : place.scale)
    model.object.userData.plantId = plant.id
    room.group.add(model.object)
    drawnPlants.set(plant.id, {
      model,
      postureKey: postureKey(plant.look),
      posture,
      easing: null,
      arriving: isArriving,
      roomId,
      spot,
      shape: plant.look.shape,
    })
    const top = new Vector3(place.x, place.y + (POT_HEIGHT + place.leafHeight) * place.scale + LABEL_LIFT, place.z)
    const base = new Vector3(place.x, place.y, place.z)
    const heroScale = HERO_HEIGHT / (POT_HEIGHT + place.leafHeight)
    builtPlants.set(plant.id, { object: model.object, top, base, scale: place.scale, heroScale, roomId })
  }

  for (const planned of plan.rooms) {
    const corner = planned.parts.position.clone()
    const parts = merged(planned.parts)
    const walls = merged(planned.walls)
    const group = new Group()
    group.userData.roomId = planned.room.id
    group.add(...parts.pieces, ...walls.pieces, ...parts.lights)
    const shade = ownShade(parts.pieces, house.materials.lampShade)
    const raised = new Group()
    const raisedPieces = merged(planned.raised).pieces
    if (raisedPieces.length > 0) raised.add(...raisedPieces)
    raised.position.y = -RAISED_TRAVEL
    setDrawn(raised, false)
    builtRooms.set(planned.room.id, {
      group,
      raised,
      lamps: parts.lights.map((light) => ({ light, full: light.intensity })),
      shade,
      corner,
    })
    placesOf.set(planned.room.id, planned.places)
    planned.room.plants.forEach((plant, index) => {
      placePlant(planned.room.id, plant, index, false)
    })
    object.add(group, raised)
  }

  const cell = plotCell(rooms)
  const plot = createPlot(cell.column, cell.row)
  object.add(plot.object)

  const drawnKey = planKey(rooms)
  const bounds = new Box3(new Vector3(0, BELOW_FLOOR, 0), new Vector3(plan.width, WALL_TOP, plan.depth))

  function fits(next: RoomToBuild[]): boolean {
    return planKey(next) === drawnKey
  }

  // A plant that leaves (watered, moved, deleted) shrinks out of its spot and
  // one that arrives grows into the first free spot of its room; the others
  // keep theirs. A posture change eases. All of it runs through pose().
  function update(next: RoomToBuild[]): 'unchanged' | 'postures' | 'replan' {
    if (!fits(next)) return 'replan'

    let changed = false
    const easingBefore = [...drawnPlants.values()].filter((drawn) => drawn.easing)
    const wanted = new Map(next.flatMap((room) => room.plants.map((plant) => [plant.id, room.id] as const)))
    const shapes = new Map(next.flatMap((room) => room.plants.map((plant) => [plant.id, plant.look.shape] as const)))
    for (const [plantId, drawn] of drawnPlants) {
      if (wanted.get(plantId) === drawn.roomId && shapes.get(plantId) === drawn.shape) continue

      drawnPlants.delete(plantId)
      builtPlants.delete(plantId)
      drawn.arriving = false
      leavingPlants.push(drawn)
      changed = true
    }
    for (const room of next) {
      for (const plant of room.plants) {
        const drawn = drawnPlants.get(plant.id)
        if (!drawn) {
          // A spot is held by a drawn plant, or by the newest shrinking copy in this
          // room of a plant coming back to it and not drawn again yet.
          const newestLeaving = new Map(
            leavingPlants
              .filter((holder) => holder.roomId === room.id)
              .map((holder) => [holder.model.object.userData.plantId, holder]),
          )
          const holders = [
            ...drawnPlants.values(),
            ...[...newestLeaving]
              .filter(([leavingId]) => wanted.get(leavingId) === room.id && !drawnPlants.has(leavingId))
              .map(([, holder]) => holder),
          ].filter((holder) => holder.roomId === room.id)
          const taken = new Set(holders.map((holder) => holder.spot))
          const reshaped = [...leavingPlants]
            .reverse()
            .find((holder) => holder.roomId === room.id && holder.model.object.userData.plantId === plant.id)
          const isOwnSpotFree =
            reshaped &&
            !holders.some(
              (holder) => holder.spot === reshaped.spot && holder.model.object.userData.plantId !== plant.id,
            )
          const free = isOwnSpotFree
            ? reshaped.spot
            : (placesOf.get(room.id) ?? []).findIndex((_, spot) => !taken.has(spot))
          if (free >= 0) placePlant(room.id, plant, free, true)
          changed = changed || free >= 0
          continue
        }

        const key = postureKey(plant.look)
        if (drawn.postureKey === key) continue

        drawn.easing = { from: drawn.posture, to: postureFor(plant.look.healthState, plant.look.personality) }
        drawn.postureKey = key
        changed = true
      }
    }
    if (!changed) return 'unchanged'

    // The stage restarts the ease for this change, so an ease already under way
    // carries on from where the plant is now.
    for (const drawn of easingBefore) {
      if (drawn.easing) drawn.easing = { from: drawn.posture, to: drawn.easing.to }
    }
    return 'postures'
  }

  function fullScale(drawn: DrawnPlant): number {
    return placesOf.get(drawn.roomId)?.[drawn.spot]?.scale ?? 1
  }

  function pose(progress: number) {
    for (const drawn of drawnPlants.values()) {
      if (drawn.arriving) {
        const grown = Math.max(drawn.model.object.scale.x, fullScale(drawn) * progress)
        drawn.model.object.scale.setScalar(Math.max(GROWN_FROM, grown))
        if (progress >= 1) drawn.arriving = false
      }
      if (!drawn.easing) continue

      drawn.posture = between(drawn.easing.from, drawn.easing.to, progress)
      drawn.model.setPosture(drawn.posture)
      if (progress >= 1) drawn.easing = null
    }
    for (const drawn of [...leavingPlants]) {
      const shrunk = Math.min(drawn.model.object.scale.x, fullScale(drawn) * (1 - progress))
      drawn.model.object.scale.setScalar(Math.max(GROWN_FROM, shrunk))
      if (progress < 1) continue

      drawn.model.object.removeFromParent()
      drawn.model.dispose()
      leavingPlants.splice(leavingPlants.indexOf(drawn), 1)
    }
  }

  function dispose() {
    for (const { model } of [...drawnPlants.values(), ...leavingPlants]) model.dispose()
    object.traverse((child) => {
      if (child instanceof Mesh || child instanceof LineSegments) child.geometry.dispose()
    })
    for (const { shade } of builtRooms.values()) shade.dispose()
    plot.dispose()
    house.dispose()
    plantPaint.dispose()
  }

  // Every material a plant or room can be drawn with, including those no part
  // uses yet (a dry leaf, a new shoot), so the stage can grey them all up front.
  // The plot's are not among them: it stays pale while a room is lit, as the
  // prototype's does.
  const materials: Material[] = [
    ...Object.values(plantPaint.materials),
    ...Object.values(house.materials),
    ...[...builtRooms.values()].map((room) => room.shade),
  ]
  return { object, bounds, rooms: builtRooms, plants: builtPlants, plot, materials, fits, update, pose, dispose }
}
