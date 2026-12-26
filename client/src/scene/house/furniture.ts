import {
  BoxGeometry,
  CylinderGeometry,
  EdgesGeometry,
  Group,
  type Material,
  Mesh,
  type Object3D,
  PlaneGeometry,
  PointLight,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { COLOURS } from '../colours'
import type { HouseMaterials } from './materials'

// Stock furniture in square-cut card. Each piece returns a group standing on
// y = 0; "back at -x" or "back at -z" says which side goes against a wall before
// any turn. The builder merges what never moves, so pieces here stay simple.

// The pale cut edge is drawn where two faces of a box meet at more than this.
const EDGE_ANGLE = 40

// A lamp's real light, as the 3D test lit its rooms: warm, short reach.
const FLOOR_LAMP_LIGHT = { intensity: 0.25 * 1.5, reach: 4.5 }
const TABLE_LAMP_LIGHT = { intensity: 0.18 * 1.5, reach: 3.6 }
const LAMP_DECAY = 2

export function place<Thing extends Object3D>(object: Thing, x: number, y: number, z: number): Thing {
  object.position.set(x, y, z)
  return object
}

export function withEdges(mesh: Mesh, materials: HouseMaterials): Mesh {
  mesh.userData.cutEdges = new EdgesGeometry(mesh.geometry, EDGE_ANGLE)
  mesh.userData.cutEdgeMaterial = materials.cutEdge
  return mesh
}

function box(width: number, height: number, depth: number, material: Material, materials: HouseMaterials): Mesh {
  return withEdges(new Mesh(new BoxGeometry(width, height, depth), material), materials)
}

function cylinder(radiusTop: number, radiusBottom: number, height: number, material: Material, segments = 10): Mesh {
  return new Mesh(new CylinderGeometry(radiusTop, radiusBottom, height, Math.min(segments, 10)), material)
}

function lamp({ intensity, reach }: { intensity: number; reach: number }, height: number): PointLight {
  const light = new PointLight(COLOURS.lampGlow, intensity, reach, LAMP_DECAY)
  light.position.y = height
  return light
}

// Back at -x, length along z.
export function sofa(materials: HouseMaterials, length = 2): Group {
  const fabric = materials.cream
  const group = new Group()
  const cushionLength = (length - 0.48) / 2
  group.add(place(box(0.9, 0.34, length, fabric, materials), 0.45, 0.25, 0))
  group.add(place(box(0.24, 0.5, length, fabric, materials), 0.12, 0.62, 0))
  group.add(place(box(0.9, 0.32, 0.2, fabric, materials), 0.45, 0.52, -length / 2 + 0.1))
  group.add(place(box(0.9, 0.32, 0.2, fabric, materials), 0.45, 0.52, length / 2 - 0.1))
  group.add(place(box(0.62, 0.14, cushionLength, fabric, materials), 0.56, 0.47, -cushionLength / 2 - 0.01))
  group.add(place(box(0.62, 0.14, cushionLength, fabric, materials), 0.56, 0.47, cushionLength / 2 + 0.01))
  const pillow = place(box(0.14, 0.34, 0.34, materials.mustard, materials), 0.32, 0.68, length / 2 - 0.42)
  pillow.rotation.z = -0.25
  group.add(pillow)
  return group
}

export function armchair(materials: HouseMaterials): Group {
  const fabric = materials.mustard
  const group = new Group()
  group.add(place(box(0.78, 0.3, 0.8, fabric, materials), 0.39, 0.27, 0))
  group.add(place(box(0.2, 0.5, 0.8, fabric, materials), 0.1, 0.6, 0))
  group.add(place(box(0.7, 0.26, 0.16, fabric, materials), 0.42, 0.5, -0.32))
  group.add(place(box(0.7, 0.26, 0.16, fabric, materials), 0.42, 0.5, 0.32))
  return group
}

export function roundTable(materials: HouseMaterials, radius = 0.45, height = 0.4): Group {
  const group = new Group()
  group.add(place(cylinder(radius, radius, 0.05, materials.wood), 0, height, 0))
  for (let leg = 0; leg < 3; leg++) {
    const angle = (leg / 3) * Math.PI * 2
    const legX = Math.cos(angle) * radius * 0.65
    const legZ = Math.sin(angle) * radius * 0.65
    group.add(place(cylinder(0.022, 0.016, height, materials.wood, 8), legX, height / 2, legZ))
  }
  return group
}

export function tableSetting(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(cylinder(0.13, 0.08, 0.06, materials.pot), -0.07, 0.03, 0.07))
  group.add(place(cylinder(0.035, 0.03, 0.08, materials.mustard), 0.2, 0.04, -0.19))
  return group
}

// Back at -z, length along x.
export function sideboard(materials: HouseMaterials, length = 1.8): Group {
  const group = new Group()
  group.add(place(box(length, 0.6, 0.45, materials.wood, materials), 0, 0.45, 0.225))
  for (const side of [-1, 1]) {
    group.add(place(cylinder(0.025, 0.02, 0.16, materials.frame, 8), side * (length / 2 - 0.12), 0.08, 0.1))
    group.add(place(cylinder(0.025, 0.02, 0.16, materials.frame, 8), side * (length / 2 - 0.12), 0.08, 0.35))
  }
  return group
}

export function bookStack(materials: HouseMaterials): Group {
  const group = new Group()
  const books: [width: number, height: number, depth: number, material: Material, turn: number][] = [
    [0.3, 0.045, 0.21, materials.mustard, 0],
    [0.27, 0.04, 0.19, materials.cream, 0.18],
    [0.24, 0.035, 0.17, materials.woodDeep, -0.12],
  ]
  let stackTop = 0
  for (const [width, height, depth, material, turn] of books) {
    const book = place(box(width, height, depth, material, materials), 0, stackTop + height / 2, 0)
    book.rotation.y = turn
    group.add(book)
    stackTop += height
  }
  return group
}

export function rug(materials: HouseMaterials, width = 2.4, depth = 1.7): Group {
  const group = new Group()
  group.add(place(new Mesh(new RoundedBoxGeometry(width, 0.02, depth, 2, 0.01), materials.rug), 0, 0.012, 0))
  const panel = new Mesh(new RoundedBoxGeometry(width - 0.32, 0.02, depth - 0.32, 2, 0.008), materials.rugInner)
  group.add(place(panel, 0, 0.018, 0))
  return group
}

export function floorLamp(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(cylinder(0.16, 0.18, 0.03, materials.frame), 0, 0.015, 0))
  group.add(place(cylinder(0.015, 0.015, 1.45, materials.frame, 8), 0, 0.74, 0))
  group.add(place(new Mesh(new CylinderGeometry(0.15, 0.24, 0.3, 10, 1, true), materials.lampShade), 0, 1.55, 0))
  group.add(lamp(FLOOR_LAMP_LIGHT, 1.45))
  return group
}

// Hangs flat against a wall at -z.
export function picture(materials: HouseMaterials, width = 0.5, height = 0.65): Group {
  const group = new Group()
  group.add(box(width, height, 0.03, materials.wood, materials))
  group.add(box(width - 0.1, height - 0.1, 0.035, materials.cream, materials))
  return group
}

// Head at -z, centred on x.
export function bed(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(1.6, 0.9, 0.08, materials.wood, materials), 0, 0.45, 0.04))
  group.add(place(box(1.6, 0.26, 2, materials.wood, materials), 0, 0.17, 1.06))
  group.add(place(box(1.52, 0.2, 1.94, materials.cream, materials), 0, 0.38, 1.07))
  group.add(place(box(1.56, 0.1, 1.25, materials.mustard, materials), 0, 0.5, 1.42))
  for (const side of [-1, 1])
    group.add(place(box(0.6, 0.12, 0.38, materials.rugInner, materials), side * 0.38, 0.52, 0.36))
  return group
}

export function tableLamp(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(cylinder(0.05, 0.06, 0.02, materials.frame), 0, 0.01, 0))
  group.add(place(cylinder(0.012, 0.012, 0.14, materials.frame, 8), 0, 0.08, 0))
  group.add(place(new Mesh(new CylinderGeometry(0.07, 0.11, 0.14, 10, 1, true), materials.lampShade), 0, 0.2, 0))
  group.add(lamp(TABLE_LAMP_LIGHT, 0.24))
  return group
}

export function bedside(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(0.42, 0.45, 0.4, materials.wood, materials), 0, 0.225, 0))
  group.add(place(tableLamp(materials), 0, 0.45, 0))
  return group
}

// Back at -x, length along z.
export function wardrobe(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(0.6, 2, 1.3, materials.wood, materials), 0.3, 1, 0))
  group.add(place(box(0.012, 1.9, 0.012, materials.woodDeep, materials), 0.602, 1, 0))
  for (const side of [-1, 1])
    group.add(place(box(0.03, 0.16, 0.02, materials.frame, materials), 0.61, 1.05, side * 0.07))
  return group
}

// Back at -z, length along x. White fronts, wood top.
export function counter(materials: HouseMaterials, length = 2): Group {
  const group = new Group()
  group.add(place(box(length, 0.86, 0.6, materials.wall, materials), 0, 0.43, 0.3))
  group.add(place(box(length + 0.02, 0.04, 0.64, materials.wood, materials), 0, 0.88, 0.31))
  return group
}

export function sink(materials: HouseMaterials, width: number, depth: number): Mesh {
  return new Mesh(new BoxGeometry(width, 0.012, depth), materials.sink)
}

export function stool(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(cylinder(0.14, 0.14, 0.02, materials.frame), 0, 0.01, 0))
  group.add(place(cylinder(0.022, 0.022, 0.44, materials.frame, 8), 0, 0.23, 0))
  group.add(place(cylinder(0.17, 0.17, 0.05, materials.mustard), 0, 0.47, 0))
  return group
}

// Back at -z, length along x.
export function bath(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(1.7, 0.55, 0.76, materials.wall, materials), 0, 0.275, 0.38))
  group.add(place(new Mesh(new BoxGeometry(1.46, 0.02, 0.52), materials.water), 0, 0.552, 0.38))
  return group
}

// Back at -x.
export function basinUnit(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(0.45, 0.8, 0.7, materials.wood, materials), 0.225, 0.4, 0))
  group.add(place(cylinder(0.2, 0.16, 0.08, materials.wall), 0.25, 0.84, 0))
  return group
}

// Back at -z.
export function toilet(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(0.42, 0.4, 0.18, materials.wall, materials), 0, 0.6, 0.09))
  group.add(place(box(0.38, 0.4, 0.5, materials.wall, materials), 0, 0.2, 0.4))
  group.add(place(box(0.36, 0.04, 0.42, materials.wall, materials), 0, 0.42, 0.42))
  return group
}

// Back at -z, centred on x.
export function desk(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(1.5, 0.05, 0.7, materials.wood, materials), 0, 0.735, 0.35))
  for (const side of [-1, 1]) {
    group.add(place(cylinder(0.02, 0.02, 0.71, materials.frame, 8), side * 0.68, 0.355, 0.08))
    group.add(place(cylinder(0.02, 0.02, 0.71, materials.frame, 8), side * 0.68, 0.355, 0.62))
  }
  group.add(place(cylinder(0.1, 0.1, 0.015, materials.frame), 0, 0.768, 0.2))
  group.add(place(cylinder(0.02, 0.02, 0.1, materials.frame, 8), 0, 0.82, 0.2))
  group.add(place(box(0.6, 0.36, 0.03, materials.frame, materials), 0, 1.04, 0.2))
  return group
}

// Faces -z, towards a desk.
export function deskChair(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(cylinder(0.22, 0.24, 0.03, materials.frame), 0, 0.015, 0))
  group.add(place(cylinder(0.025, 0.025, 0.4, materials.frame, 8), 0, 0.22, 0))
  group.add(place(box(0.46, 0.08, 0.46, materials.mustard, materials), 0, 0.46, 0))
  group.add(place(box(0.44, 0.42, 0.07, materials.mustard, materials), 0, 0.74, 0.22))
  return group
}

// Back at -x, length along z.
export function bookshelf(materials: HouseMaterials): Group {
  const group = new Group()
  const shelfHeights = [0.06, 0.5, 0.94, 1.38, 1.78]
  const rows: [z: number, width: number, material: Material][][] = [
    [
      [-0.32, 0.5, materials.mustard],
      [0.3, 0.36, materials.cream],
    ],
    [
      [-0.2, 0.7, materials.rugInner],
      [0.42, 0.2, materials.woodDeep],
    ],
    [
      [-0.4, 0.3, materials.woodDeep],
      [0.1, 0.5, materials.cream],
    ],
    [[0.05, 0.8, materials.mustard]],
  ]
  group.add(place(box(0.03, 1.8, 1.3, materials.woodDeep, materials), 0.015, 0.9, 0))
  for (const side of [-1, 1]) group.add(place(box(0.35, 1.8, 0.04, materials.wood, materials), 0.175, 0.9, side * 0.63))
  for (const height of shelfHeights)
    group.add(place(box(0.33, 0.035, 1.24, materials.wood, materials), 0.18, height, 0))
  rows.forEach((blocks, row) => {
    for (const [z, width, material] of blocks) {
      group.add(place(box(0.22, 0.3, width, material, materials), 0.19, shelfHeights[row] + 0.17, z))
    }
  })
  return group
}

// Back at -x, length along z.
export function bench(materials: HouseMaterials): Group {
  const group = new Group()
  group.add(place(box(0.42, 0.4, 1.3, materials.wood, materials), 0.21, 0.2, 0))
  group.add(place(box(0.4, 0.07, 1.24, materials.cream, materials), 0.21, 0.435, 0))
  return group
}

// A wooden box of soil. Length along z.
export function raisedBed(materials: HouseMaterials, length = 1.8, width = 0.7, height = 0.35): Group {
  const group = new Group()
  group.add(place(box(width, height, length, materials.wood, materials), 0, height / 2, 0))
  group.add(place(new Mesh(new BoxGeometry(width - 0.12, 0.02, length - 0.12), materials.soil), 0, height + 0.005, 0))
  return group
}

export function steppingStone(materials: HouseMaterials): Mesh {
  const stone = box(0.52, 0.04, 0.52, materials.stone, materials)
  stone.position.y = 0.02
  return stone
}

// Boundaries run along +x from 0 to length, centred on z = 0.
export function fence(materials: HouseMaterials, length: number): Group {
  const group = new Group()
  const posts = Math.max(2, Math.round(length) + 1)
  for (let post = 0; post < posts; post++) {
    const postX = 0.12 + (post / (posts - 1)) * (length - 0.24)
    group.add(place(box(0.07, 0.62, 0.07, materials.wood, materials), postX, 0.31, 0))
  }
  for (const height of [0.24, 0.5]) {
    group.add(place(box(length - 0.2, 0.06, 0.03, materials.wood, materials), length / 2, height, 0))
  }
  return group
}

export function glassRail(materials: HouseMaterials, length: number): Group {
  const group = new Group()
  for (const railX of [0.1, length / 2, length - 0.1]) {
    group.add(place(cylinder(0.02, 0.02, 0.92, materials.wall, 8), railX, 0.46, 0))
  }
  group.add(place(box(length - 0.1, 0.04, 0.05, materials.wall, materials), length / 2, 0.93, 0))
  group.add(place(new Mesh(new PlaneGeometry(length - 0.24, 0.8), materials.glass), length / 2, 0.48, 0))
  return group
}
