import {
  BoxGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LineSegments,
  Mesh,
  Shape,
  Vector3,
} from 'three'
import { COLOURS } from '../colours'
import { paper } from '../materials'
import { merged } from './builder'
import { place, withEdges } from './furniture'
import { createHouseMaterials, type HouseMaterials } from './materials'

// The house closed up: what stands for it while there is nothing to show
// inside. One room's footprint, centred on the origin and standing on y = 0.
//
//        ______    the ridge runs along x
//       /      /\
//      /______/  \     the gable faces +x, front right, with the window
//      |  __  |  |     the long wall faces +z, front left, with the door
//      |_|  |_|__|

const HALF = 2
const EAVES = 2.4
const RIDGE = 3.9
// How far the roof reaches past the walls, and its thickness measured upright.
const ROOF_REACH = 0.1
const ROOF_THICKNESS = 0.1
const DOOR = { x: 0.13, width: 1.05, height: 1.5, depth: 0.06 }
const KNOB = { x: 0.45, y: 0.66, radius: 0.055 }
const WINDOW = { z: -0.07, width: 1.45, bottom: 1.1, height: 0.9, bar: 0.05 }
const WINDOW_GLOW = 0.35
// The green light off the ground greys an upright wall, which nothing hides
// here as furniture does in a room. A little warmth of its own brings the card
// back to the colour of paper.
const WALL_WARMTH = 0.2
const DOOR_WARMTH = 0.25

// The square of the world a picture of the shut house shows, in metres, seen
// from the house's own angle: the house and the shadow it throws, with a margin.
export const SHUT_FRAME = { half: 3.4, lookAt: new Vector3(0, 1.45, 0) }
// How far round it, in metres, its shadows are drawn.
export const SHUT_SHADOW_REACH = 6

// stand is where it stands and how large; object, inside it, is what lifts away.
export type ShutModel = {
  stand: Group
  object: Group
  setLit: (isLit: boolean) => void
  dispose: () => void
}

// An outline drawn across the gable (z, then y), pulled out along x.
function alongRidge(outline: [number, number][], halfLength: number): ExtrudeGeometry {
  const shape = new Shape()
  for (const [index, [z, y]] of outline.entries()) {
    if (index === 0) shape.moveTo(-z, y)
    else shape.lineTo(-z, y)
  }
  const geometry = new ExtrudeGeometry(shape, { depth: halfLength * 2, bevelEnabled: false })
  geometry.translate(0, 0, -halfLength)
  geometry.rotateY(Math.PI / 2)
  return geometry
}

function walls(materials: HouseMaterials): Mesh {
  const outline: [number, number][] = [
    [-HALF, 0],
    [HALF, 0],
    [HALF, EAVES],
    [0, RIDGE],
    [-HALF, EAVES],
  ]
  return withEdges(new Mesh(alongRidge(outline, HALF), materials.wall), materials)
}

function roof(materials: HouseMaterials): Mesh {
  const edge = HALF + ROOF_REACH
  const edgeHeight = EAVES - (ROOF_REACH * (RIDGE - EAVES)) / HALF
  const outline: [number, number][] = [
    [-edge, edgeHeight],
    [0, RIDGE],
    [edge, edgeHeight],
    [edge, edgeHeight + ROOF_THICKNESS],
    [0, RIDGE + ROOF_THICKNESS],
    [-edge, edgeHeight + ROOF_THICKNESS],
  ]
  return withEdges(new Mesh(alongRidge(outline, edge), materials.roof), materials)
}

function door(materials: HouseMaterials): Group {
  const group = new Group()
  const leaf = new Mesh(new BoxGeometry(DOOR.width, DOOR.height, DOOR.depth), materials.wood)
  group.add(place(withEdges(leaf, materials), DOOR.x, DOOR.height / 2, HALF + DOOR.depth / 2))
  const knob = new Mesh(new IcosahedronGeometry(KNOB.radius, 1), materials.woodDeep)
  group.add(place(knob, KNOB.x, KNOB.y, HALF + DOOR.depth + KNOB.radius / 2))
  return group
}

// Four panes: a frame and a cross of bars standing a little proud of the glass.
function windowBars(materials: HouseMaterials): Group {
  const { z, width, bottom, height, bar } = WINDOW
  const group = new Group()
  const middle = bottom + height / 2
  const inset = bar / 2
  const strip = (tall: number, wide: number, y: number, at: number) =>
    place(withEdges(new Mesh(new BoxGeometry(bar, tall, wide), materials.wall), materials), HALF + inset, y, at)
  const upright = (at: number) => strip(height, bar, middle, at)
  const rail = (y: number) => strip(bar, width, y, z)
  group.add(upright(z - width / 2 + inset), upright(z), upright(z + width / 2 - inset))
  group.add(rail(bottom + inset), rail(middle), rail(bottom + height - inset))
  return group
}

export function createShutHouse(): ShutModel {
  const { materials, dispose: disposeMaterials } = createHouseMaterials()
  materials.wall.emissive = new Color(COLOURS.accentKitchen)
  materials.wall.emissiveIntensity = WALL_WARMTH
  materials.wood.emissive = new Color(COLOURS.wood)
  materials.wood.emissiveIntensity = DOOR_WARMTH
  const still = new Group()
  still.add(walls(materials), roof(materials), door(materials), windowBars(materials))
  const object = new Group()
  object.add(...merged(still).pieces)

  const glass = paper('windowDark')
  const paneDepth = 0.02
  const pane = new Mesh(new BoxGeometry(paneDepth, WINDOW.height, WINDOW.width), glass)
  object.add(place(pane, HALF + paneDepth / 2, WINDOW.bottom + WINDOW.height / 2, WINDOW.z))

  function setLit(isLit: boolean) {
    const colour = isLit ? COLOURS.mustard : COLOURS.windowDark
    glass.color = new Color(colour)
    glass.emissive = new Color(colour)
    glass.emissiveIntensity = isLit ? WINDOW_GLOW : 0
  }

  const stand = new Group()
  stand.add(object)

  return {
    stand,
    object,
    setLit,
    dispose: () => {
      object.traverse((child) => {
        if (child instanceof Mesh || child instanceof LineSegments) child.geometry.dispose()
      })
      glass.dispose()
      disposeMaterials()
    },
  }
}
