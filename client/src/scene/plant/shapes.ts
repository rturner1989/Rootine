import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PlantShape } from '../../types/species'
import type { PlantMaterials } from '../materials'
import type { Posture } from './posture'

// Each species is drawn as one of eight shapes. The shapes are chunky on
// purpose, few big leaves like the furniture, and every plant's leaves merge
// into one mesh per colour, so a plant costs a few draws, not dozens.

const POT_HEIGHT = 0.28

// A droop is drawn on a curve, so a small one shows at tile size while the
// full collapse stays where it was: watchful's 0.2 draws as 0.38.
const DROOP_CURVE = 0.6
const GOLDEN_TURN = 2.39996

// A trailing plant's leaves are small: drawn at the others' scale, its droop
// hardly showed on a tile.
const TRAILING_SCALE = 1.35

// A lean tips the top toward +z: the front-left of the picture, half toward the
// house's camera and half across it, so it shows as a tilt rather than being
// foreshortened away.
const LEAN_AXIS = new Vector3(1, 0, 0)

// A leaf runs along +x from its base; a blade and a stem stand along +y.
type Pieces = { leaf: BufferGeometry; blade: BufferGeometry; stem: BufferGeometry; ball: BufferGeometry }

// Cut from flat card and creased down the middle: a spine, and an edge either
// side folded up, broad near the stem and dipping to a blunt tip.
function leafGeometry(): BufferGeometry {
  const along = [0, 0.18, 0.45, 0.75, 1]
  const wide = [0.02, 0.34, 0.5, 0.32, 0]
  const points: number[] = []
  const faces: number[] = []
  along.forEach((distance, index) => {
    const dip = -0.9 * distance * distance
    const edgeHeight = dip + 1.7 * wide[index]
    points.push(distance, dip, 0, distance, edgeHeight, wide[index], distance, edgeHeight, -wide[index])
    if (index === 0) return

    const now = index * 3
    const last = now - 3
    faces.push(last, last + 1, now, last + 1, now + 1, now, last, now, last + 2, last + 2, now, now + 2)
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

function createPieces(): Pieces {
  return {
    leaf: leafGeometry(),
    blade: new ConeGeometry(0.5, 1, 4, 1).translate(0, 0.5, 0),
    stem: new CylinderGeometry(0.5, 0.5, 1, 4).translate(0, 0.5, 0),
    ball: new SphereGeometry(0.5, 8, 5),
  }
}

// A steady stand-in for chance: the same plant comes out the same every time.
function vary(index: number, salt: number): number {
  const wave = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453
  return wave - Math.floor(wave)
}

type Placing = { move?: [number, number, number]; heading?: number; lean?: number; size?: [number, number, number] }

// Turn to a heading, lean away from upright, then move and size, all inside the
// frame of whatever the piece grows from.
function frame(parent: Matrix4 | null, { move = [0, 0, 0], heading = 0, lean = 0, size = [1, 1, 1] }: Placing = {}) {
  const local = new Matrix4().compose(
    new Vector3(...move),
    new Quaternion().setFromEuler(new Euler(0, heading, lean, 'YZX')),
    new Vector3(...size),
  )
  return parent ? parent.clone().multiply(local) : local
}

class Foliage {
  private pieces = new Map<Material, BufferGeometry[]>()

  add(piece: BufferGeometry, material: Material, placing: Matrix4) {
    const placed = this.pieces.get(material) ?? []
    placed.push(piece.clone().applyMatrix4(placing))
    this.pieces.set(material, placed)
  }

  // Moves everything added so far, as when the crown is lifted onto the pot and leaned.
  transform(placing: Matrix4) {
    for (const geometries of this.pieces.values()) {
      for (const geometry of geometries) geometry.applyMatrix4(placing)
    }
  }

  // One mesh, each colour a group of its geometry, so a plant is one piece to draw.
  build(): Mesh {
    const materials = [...this.pieces.keys()]
    const byColour = materials.map((material) => {
      const geometries = this.pieces.get(material) ?? []
      const merged = mergeGeometries(geometries)
      for (const geometry of geometries) geometry.dispose()
      return merged
    })
    const mesh = new Mesh(mergeGeometries(byColour, true), materials)
    for (const geometry of byColour) geometry.dispose()
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}

type Drawing = {
  foliage: Foliage
  pieces: Pieces
  materials: PlantMaterials
  height: number
  hang: number
  posture: Posture
}

function twoGreens(materials: PlantMaterials, index: number) {
  return index % 2 ? materials.leafDeep : materials.leaf
}

function leafy({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  for (let index = 0; index < 5; index++) {
    const lean = 0.2 + 0.35 * vary(index, 1) + droop * 0.75
    const length = height * (0.5 + 0.42 * vary(index, 2)) * (1 - 0.1 * droop)
    const stem = frame(null, { heading: index * GOLDEN_TURN, lean: -lean })
    const material = index < dryLeaves ? materials.dryLeaf : twoGreens(materials, index)
    foliage.add(pieces.stem, materials.leafDeep, frame(stem, { size: [0.035, length, 0.035] }))
    foliage.add(
      pieces.leaf,
      material,
      frame(stem, {
        move: [0, length, 0],
        lean: lean - 0.15 - droop * 0.85,
        size: [height * 0.5, height * 0.09, height * 0.4],
      }),
    )
  }
  if (!hasShoot) return

  foliage.add(pieces.stem, materials.lime, frame(null, { size: [0.03, height * 0.34, 0.03] }))
  foliage.add(
    pieces.leaf,
    materials.lime,
    frame(null, { move: [0, height * 0.34, 0], lean: 1.1, size: [height * 0.22, height * 0.05, height * 0.14] }),
  )
}

function trailing({ foliage, pieces, materials, height, hang, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  const size = (0.7 + 0.3 * height) * TRAILING_SCALE
  for (let index = 0; index < 6; index++) {
    const lean = 0.35 + 0.7 * vary(index, 3) - droop * 0.75
    foliage.add(
      pieces.leaf,
      twoGreens(materials, index),
      frame(null, {
        move: [0, 0.04, 0],
        heading: index * GOLDEN_TURN,
        lean,
        size: [0.26 * size, 0.05 * size, 0.2 * size],
      }),
    )
  }
  for (let vine = 0; vine < 4; vine++) {
    const heading = frame(null, { heading: vine * GOLDEN_TURN + 0.6 })
    const drop = (POT_HEIGHT * 0.85 + hang) * (0.6 + 0.4 * vary(vine, 4)) * (1 + 0.35 * droop)
    const steps = Math.max(3, Math.round(drop / 0.12))
    for (let step = 0; step <= steps; step++) {
      const along = step / steps
      const out = 0.23 + 0.05 * Math.sin(along * 3.1) - droop * 0.06
      const side = (step % 2 ? 1 : -1) * 0.04
      const material = vine < dryLeaves && step > 0 ? materials.dryLeaf : twoGreens(materials, step + vine)
      foliage.add(
        pieces.leaf,
        material,
        frame(heading, {
          move: [out, 0.05 - along * drop, side],
          lean: -1.15 - droop * 0.4,
          size: [0.19 * size, 0.04 * size, 0.14 * size],
        }),
      )
    }
  }
  if (!hasShoot) return

  foliage.add(
    pieces.leaf,
    materials.lime,
    frame(null, { move: [0, 0.06, 0], lean: 1.2, size: [0.16 * size, 0.04 * size, 0.11 * size] }),
  )
}

function rosette({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  const rings: [count: number, lean: number, length: number][] = [
    [5, 1, 0.72],
    [3, 0.45, 0.95],
  ]
  rings.forEach(([count, lean, length], ring) => {
    for (let index = 0; index < count; index++) {
      const heading = (index / count) * Math.PI * 2 + ring * 0.6
      let material = ring % 2 ? materials.succulentDeep : materials.succulent
      if (ring === 0 && index < dryLeaves) material = materials.dryLeaf
      foliage.add(
        pieces.blade,
        material,
        frame(null, {
          heading,
          lean: -(lean + droop * 0.42),
          size: [height * 0.1, height * length * (1 - 0.1 * droop), height * 0.26],
        }),
      )
    }
  })
  if (hasShoot)
    foliage.add(pieces.blade, materials.lime, frame(null, { size: [height * 0.06, height * 0.4, height * 0.12] }))
}

function strappy({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  for (let index = 0; index < 6; index++) {
    const length = height * (0.6 + 0.4 * vary(index, 5))
    const lean = 0.06 + 0.25 * vary(index, 6) + droop * (0.25 + 0.5 * vary(index, 13))
    const material = index < dryLeaves ? materials.dryLeaf : twoGreens(materials, index)
    foliage.add(
      pieces.blade,
      material,
      frame(null, { heading: index * GOLDEN_TURN, lean: -lean, size: [height * 0.05, length, height * 0.17] }),
    )
  }
  if (hasShoot) {
    foliage.add(pieces.blade, materials.lime, frame(null, { size: [height * 0.035, height * 0.4, height * 0.09] }))
  }
}

function tree({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  const trunk = frame(null, { lean: -(0.07 + droop * 0.18) })
  foliage.add(pieces.stem, materials.trunk, frame(trunk, { size: [0.08, height * 0.54, 0.08] }))
  for (const heading of [0.4, 2.6, 4.5]) {
    foliage.add(
      pieces.stem,
      materials.trunk,
      frame(trunk, {
        move: [0, height * 0.48, 0],
        heading,
        lean: -(0.75 + droop * 0.7),
        size: [0.045, height * 0.22, 0.045],
      }),
    )
  }
  for (let index = 0; index < 6; index++) {
    const across = height * (0.28 + 0.1 * vary(index, 7))
    const out = height * 0.2 * Math.sqrt(vary(index, 8)) * (1 + 1.1 * droop)
    const heading = frame(trunk, { heading: index * GOLDEN_TURN })
    let material = index % 2 ? materials.leafDeep : materials.olive
    if (index < dryLeaves) material = materials.dryLeaf
    foliage.add(
      pieces.ball,
      material,
      frame(heading, {
        move: [out, height * (0.76 - droop * 0.32 + 0.14 * (vary(index, 9) - 0.5)), 0],
        size: [across, across * (0.9 - 0.2 * droop), across],
      }),
    )
  }
  if (hasShoot) {
    foliage.add(
      pieces.ball,
      materials.lime,
      frame(trunk, { move: [0, height * 0.98, 0], size: [height * 0.14, height * 0.14, height * 0.14] }),
    )
  }
}

function fern({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  for (let frond = 0; frond < 7; frond++) {
    const heading = frame(null, { heading: frond * GOLDEN_TURN })
    const reach = height * (0.55 + 0.25 * vary(frond, 10))
    const lift = (0.8 + 0.2 * vary(frond, 11)) * (1 - 0.9 * droop)
    for (let step = 0; step < 4; step++) {
      const along = step / 4
      const up = height * (1.7 * along - 1.45 * along * along) * lift
      const slope = Math.atan2(height * (1.7 - 2.9 * along) * lift, reach)
      let material = step % 2 ? materials.leaf : materials.lime
      if (frond < dryLeaves) material = materials.dryLeaf
      foliage.add(
        pieces.leaf,
        material,
        frame(heading, {
          move: [reach * along, up, 0],
          lean: slope,
          size: [(reach / 4) * 1.5, height * 0.035, height * 0.2 * (1 - along * 0.5)],
        }),
      )
    }
  }
  if (hasShoot)
    foliage.add(pieces.blade, materials.lime, frame(null, { size: [height * 0.04, height * 0.45, height * 0.07] }))
}

// A cactus barely shows how it feels: it leans a little, its arms sag, a tip yellows.
function cactus({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  const across = height * 0.26
  const body = frame(null, { lean: -droop * 0.12 })
  const arms: [heading: number, base: number, reach: number, rise: number][] = [
    [0, 0.36, 0.2, 0.26],
    [Math.PI, 0.5, 0.17, 0.18],
  ]
  foliage.add(pieces.stem, materials.cactus, frame(body, { size: [across, height * 0.78, across] }))
  foliage.add(
    pieces.ball,
    dryLeaves > 0 ? materials.dryLeaf : materials.cactus,
    frame(body, { move: [0, height * 0.78, 0], size: [across, across, across] }),
  )
  for (const [heading, base, reach, rise] of arms) {
    const side = frame(body, { heading })
    const arm = height * 0.12
    const elbow = frame(side, { move: [height * reach, height * base, 0], lean: -droop * 0.6 })
    foliage.add(
      pieces.stem,
      materials.cactus,
      frame(side, { move: [0, height * base, 0], lean: -Math.PI / 2, size: [arm, height * reach, arm] }),
    )
    foliage.add(pieces.ball, materials.cactus, frame(elbow, { size: [arm, arm, arm] }))
    foliage.add(pieces.stem, materials.cactus, frame(elbow, { size: [arm, height * rise, arm] }))
    foliage.add(pieces.ball, materials.cactus, frame(elbow, { move: [0, height * rise, 0], size: [arm, arm, arm] }))
  }
  if (hasShoot) {
    foliage.add(
      pieces.ball,
      materials.lime,
      frame(body, { move: [0, height * 0.92, 0], size: [across * 0.45, across * 0.45, across * 0.45] }),
    )
  }
}

function bushy({ foliage, pieces, materials, height, posture: { droop, dryLeaves, hasShoot } }: Drawing) {
  const core = height * 0.55
  foliage.add(
    pieces.ball,
    materials.leafDeep,
    frame(null, {
      move: [0, height * 0.4 * (1 - 0.2 * droop), 0],
      size: [core * (1 + 0.1 * droop), core * (1 - 0.4 * droop), core * (1 + 0.1 * droop)],
    }),
  )
  for (let index = 0; index < 10; index++) {
    const spoke = frame(null, {
      move: [0, height * 0.38, 0],
      heading: index * GOLDEN_TURN,
      lean: 0.15 + 1.1 * vary(index, 12) - droop * 1.0,
    })
    let material = index % 3 ? materials.leaf : materials.lime
    if (index < dryLeaves) material = materials.dryLeaf
    foliage.add(
      pieces.leaf,
      material,
      frame(spoke, { move: [height * 0.2, 0, 0], size: [height * 0.26, height * 0.05, height * 0.2] }),
    )
  }
  if (hasShoot) {
    foliage.add(
      pieces.leaf,
      materials.lime,
      frame(null, { move: [0, height * 0.62, 0], lean: 1.2, size: [height * 0.18, height * 0.04, height * 0.12] }),
    )
  }
}

const SHAPES: Record<PlantShape, (drawing: Drawing) => void> = {
  leafy,
  trailing,
  rosette,
  strappy,
  tree,
  fern,
  cactus,
  bushy,
}

// What a dramatic plant drops: a piece of its own kind, lying against the pot on
// the side the camera sees, close enough to stay on a shelf.
const FALLEN_PLACINGS: Record<PlantShape, { piece: keyof Pieces; placing: Placing }> = {
  leafy: { piece: 'leaf', placing: { move: [0.16, 0.03, 0.08], heading: -1.0, size: [0.3, 0.05, 0.24] } },
  trailing: { piece: 'leaf', placing: { move: [0.16, 0.03, 0.08], heading: -1.0, size: [0.26, 0.05, 0.2] } },
  fern: { piece: 'leaf', placing: { move: [0.16, 0.03, 0.08], heading: -1.0, size: [0.3, 0.05, 0.2] } },
  bushy: { piece: 'leaf', placing: { move: [0.16, 0.03, 0.08], heading: -1.0, size: [0.26, 0.05, 0.2] } },
  rosette: {
    piece: 'blade',
    placing: { move: [0.16, 0.03, 0.08], heading: -1.0, lean: -Math.PI / 2, size: [0.06, 0.32, 0.14] },
  },
  strappy: {
    piece: 'blade',
    placing: { move: [0.16, 0.03, 0.08], heading: -1.0, lean: -Math.PI / 2, size: [0.04, 0.34, 0.1] },
  },
  tree: { piece: 'ball', placing: { move: [0.26, 0.09, 0.18], size: [0.21, 0.18, 0.21] } },
  cactus: { piece: 'ball', placing: { move: [0.26, 0.08, 0.18], size: [0.17, 0.17, 0.17] } },
}

export type PlantModel = {
  object: Group
  setPosture: (posture: Posture) => void
  dispose: () => void
}

// `height` is how tall the leaves stand above the pot. `hang` lengthens a
// trailing plant's vines: more on a shelf than on the floor. Even at 0 the vines
// reach a little below the pot's base, so a plant on the floor needs its hang
// clamped when the house places one there.
export function createPlant(
  shape: PlantShape,
  materials: PlantMaterials,
  { height, hang }: { height: number; hang: number },
): PlantModel {
  const pieces = createPieces()
  const object = new Group()
  const pot = new Foliage()
  pot.add(
    new CylinderGeometry(0.2, 0.15, POT_HEIGHT, 8),
    materials.terracotta,
    frame(null, { move: [0, POT_HEIGHT / 2, 0] }),
  )
  pot.add(new CylinderGeometry(0.18, 0.18, 0.02, 8), materials.soil, frame(null, { move: [0, POT_HEIGHT, 0] }))
  const potMesh = pot.build()
  object.add(potMesh)
  let leaves: Mesh | null = null

  function freeLeaves() {
    if (!leaves) return

    object.remove(leaves)
    leaves.geometry.dispose()
    leaves = null
  }

  // The crown and any dropped piece are one mesh: the crown is lifted onto the
  // pot and leaned before the dropped piece joins it where it lies.
  function setPosture(posture: Posture) {
    freeLeaves()
    const foliage = new Foliage()
    const drawn = { ...posture, droop: posture.droop ** DROOP_CURVE }
    SHAPES[shape]({ foliage, pieces, materials, height, hang, posture: drawn })
    const lean = new Quaternion().setFromAxisAngle(LEAN_AXIS, posture.lean)
    foliage.transform(new Matrix4().compose(new Vector3(0, POT_HEIGHT, 0), lean, new Vector3(1, 1, 1)))
    if (posture.hasFallenLeaf) {
      const { piece, placing } = FALLEN_PLACINGS[shape]
      foliage.add(pieces[piece], materials.dryLeaf, frame(null, placing))
    }
    leaves = foliage.build()
    object.add(leaves)
  }

  function dispose() {
    freeLeaves()
    potMesh.geometry.dispose()
    for (const piece of Object.values(pieces)) piece.dispose()
  }

  return { object, setPosture, dispose }
}
