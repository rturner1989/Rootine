import { Group, type Object3D } from 'three'
import type { RoomKind } from '../../utils/house/rooms'
import {
  armchair,
  basinUnit,
  bath,
  bed,
  bedside,
  bench,
  bookStack,
  bookshelf,
  counter,
  desk,
  deskChair,
  floorLamp,
  picture,
  place,
  raisedBed,
  roundTable,
  rug,
  sideboard,
  sink,
  sofa,
  steppingStone,
  stool,
  tableLamp,
  tableSetting,
  toilet,
  wardrobe,
} from './furniture'
import type { HouseMaterials } from './materials'

// One furniture set per kind of room, laid out for a 4 by 4 room whose back
// corner is at 0, 0. Furniture stands against the two back walls (x = 0 and
// z = 0); the last 1.2m of every wall stays clear for a doorway.
//
// A set gives:
//   group    the furniture
//   places   where plants stand, in the order plants take them: on furniture
//            first, then along the front edge
//   windows  which back walls may take a window when they are outside walls
export type Place = { x: number; y: number; z: number; leafHeight: number; scale: number }
export type RoomSet = { group: Group; places: Place[]; windows: { left: boolean; back: boolean } }

const CLEAR = 0.14
const QUARTER_TURN = Math.PI / 2

type PlaceRow = [x: number, y: number, z: number, leafHeight: number, scale: number]

function places(rows: PlaceRow[]): Place[] {
  return rows.map(([x, y, z, leafHeight, scale]) => ({ x, y, z, leafHeight, scale }))
}

function at<Thing extends Object3D>(object: Thing, x: number, z: number, turn = 0, y = 0): Thing {
  object.position.set(x, y, z)
  object.rotation.y = turn
  return object
}

// Something hung on a back wall ('left' is x = 0, 'back' is z = 0) is left out
// when that wall stands low.
function hung<Thing extends Object3D>(object: Thing, wall: 'left' | 'back'): Thing {
  object.userData.hangsOn = wall
  return object
}

function living(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(rug(materials), 1.95, 1.75))
  group.add(at(sofa(materials), CLEAR, 1.6))
  group.add(at(roundTable(materials), 1.75, 1.65))
  group.add(at(tableSetting(materials), 1.75, 1.65, 0, 0.425))
  group.add(at(armchair(materials), 3.05, 2.5, Math.PI * 0.85))
  group.add(at(sideboard(materials), 1.75, CLEAR))
  group.add(at(bookStack(materials), 1.25, CLEAR + 0.23, 0, 0.75))
  group.add(at(floorLamp(materials), 0.45, 0.42))
  group.add(hung(at(picture(materials), 1.45, 0.125, 0, 1.6), 'back'))
  group.add(hung(at(picture(materials, 0.4, 0.5), 2.1, 0.125, 0, 1.65), 'back'))
  return {
    group,
    places: places([
      [3.45, 0, 1.05, 1.25, 1],
      [2.3, 0.75, CLEAR + 0.22, 0.55, 0.6],
      [1.15, 0, 3.45, 0.8, 0.85],
      [2.3, 0, 3.45, 1, 0.9],
      [1.7, 0.75, CLEAR + 0.23, 0.45, 0.5],
      [3.45, 0, 2.2, 0.9, 0.85],
      [0.45, 0, 3.45, 0.7, 0.75],
      [3.45, 0, 0.35, 0.8, 0.8],
    ]),
    windows: { left: true, back: false },
  }
}

function bedroom(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(rug(materials, 2, 1.3), 1.9, 2.55))
  group.add(at(bed(materials), 1.9, CLEAR))
  group.add(at(bedside(materials), 0.82, CLEAR + 0.22))
  group.add(at(wardrobe(materials), CLEAR, 1.9))
  return {
    group,
    places: places([
      [3.45, 0, 1.2, 1.1, 0.95],
      [1.1, 0, 3.45, 0.8, 0.8],
      [3.4, 0, 2.3, 0.6, 0.7],
      [2.2, 0, 3.45, 0.9, 0.85],
      [0.35, 0, 0.45, 0.9, 0.8],
      [3.45, 0, 0.35, 0.8, 0.8],
      [0.45, 0, 3.45, 0.7, 0.75],
      [1.65, 0, 3.45, 0.6, 0.65],
    ]),
    windows: { left: false, back: true },
  }
}

function kitchen(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(counter(materials, 2.6), 1.44, CLEAR))
  group.add(at(counter(materials, 1.75), CLEAR, 1.62, QUARTER_TURN))
  group.add(place(sink(materials, 0.5, 0.36), 1.7, 0.906, CLEAR + 0.3))
  group.add(place(sink(materials, 0.42, 0.5), CLEAR + 0.3, 0.906, 1.7))
  group.add(at(roundTable(materials, 0.5, 0.72), 2.45, 2.3))
  group.add(at(tableSetting(materials), 2.45, 2.3, 0.6, 0.745))
  group.add(at(stool(materials), 1.8, 2.55))
  group.add(at(stool(materials), 2.95, 1.65))
  group.add(at(tableLamp(materials), 1.05, CLEAR + 0.2, 0, 0.9))
  return {
    group,
    places: places([
      [0.48, 0.9, 0.46, 0.5, 0.55],
      [2.45, 0.9, CLEAR + 0.24, 0.45, 0.5],
      [0.45, 0.9, 2.3, 0.45, 0.5],
      [1.05, 0, 3.45, 0.9, 0.85],
      [3.5, 0, 0.9, 1.1, 0.9],
      [2.2, 0, 3.45, 0.8, 0.8],
      [3.45, 0, 2.4, 0.8, 0.8],
      [0.45, 0, 3.45, 0.7, 0.75],
    ]),
    windows: { left: true, back: true },
  }
}

function bathroom(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(bath(materials), 1, CLEAR))
  group.add(at(toilet(materials), 2.35, CLEAR))
  group.add(at(basinUnit(materials), CLEAR, 1.8))
  group.add(hung(at(picture(materials, 0.55, 0.7), 0.125, 1.8, QUARTER_TURN, 1.55), 'left'))
  group.add(at(rug(materials, 1.3, 0.75), 1.05, 1.4))
  group.add(at(tableLamp(materials), CLEAR + 0.12, 1.55, 0, 0.8))
  return {
    group,
    places: places([
      [3.45, 0, 1.2, 1, 0.9],
      [2.35, 0.8, CLEAR + 0.09, 0.4, 0.42],
      [0.5, 0, 2.55, 0.7, 0.7],
      [1.6, 0, 3.45, 0.8, 0.8],
      [3.45, 0, 2.3, 0.8, 0.8],
      [0.5, 0, 3.45, 0.6, 0.7],
      [2.5, 0, 3.45, 0.7, 0.75],
      [3.45, 0, 0.35, 0.7, 0.75],
    ]),
    windows: { left: false, back: true },
  }
}

function office(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(rug(materials, 2, 1.5), 1.75, 1.7))
  group.add(at(desk(materials), 1.5, CLEAR))
  group.add(at(deskChair(materials), 1.5, 1.15))
  group.add(at(bookshelf(materials), CLEAR, 1.95))
  group.add(at(tableLamp(materials), 0.95, CLEAR + 0.18, 0, 0.76))
  return {
    group,
    places: places([
      [2.05, 0.76, CLEAR + 0.45, 0.45, 0.5],
      [0.34, 1.8, 1.95, 0.5, 0.55],
      [3.45, 0, 1.2, 1.2, 1],
      [1.1, 0, 3.45, 0.8, 0.8],
      [2.3, 0, 3.45, 0.9, 0.85],
      [3.45, 0, 2.3, 0.8, 0.8],
      [0.4, 0, 3.45, 0.7, 0.75],
      [3.45, 0, 0.35, 0.8, 0.8],
    ]),
    windows: { left: false, back: true },
  }
}

function other(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(rug(materials, 1.3, 2.3), 2.05, 1.95))
  group.add(at(bench(materials), CLEAR, 1.6))
  group.add(at(sideboard(materials, 1.3), 1.55, CLEAR))
  group.add(at(tableLamp(materials), 1.95, CLEAR + 0.22, 0, 0.75))
  group.add(hung(at(picture(materials, 0.6, 0.6), 1.55, 0.125, 0, 1.6), 'back'))
  return {
    group,
    places: places([
      [1.2, 0.75, CLEAR + 0.22, 0.5, 0.55],
      [3.45, 0, 1.2, 1.1, 0.95],
      [1.1, 0, 3.45, 0.8, 0.8],
      [2.3, 0, 3.45, 0.9, 0.85],
      [3.45, 0, 2.3, 0.8, 0.8],
      [0.45, 0, 0.45, 0.9, 0.8],
      [0.4, 0, 3.45, 0.7, 0.75],
      [3.45, 0, 0.35, 0.8, 0.8],
    ]),
    windows: { left: true, back: false },
  }
}

// Outdoor spaces have no walls of their own. Their back edge (z = 0) is the
// side nearest the house, and the house's door opens at x 2.8 to 3.75 on it.
function garden(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(steppingStone(materials), 3.27, 0.55))
  group.add(at(steppingStone(materials), 3.15, 1.25, 0.2))
  group.add(at(steppingStone(materials), 2.9, 1.95, -0.15))
  group.add(at(raisedBed(materials), 0.6, 1.7))
  group.add(at(bench(materials), 2.5, 3.8, QUARTER_TURN))
  return {
    group,
    places: places([
      [0.6, 0.36, 1.1, 0.7, 0.7],
      [0.6, 0.36, 1.75, 0.9, 0.75],
      [0.6, 0.36, 2.35, 0.6, 0.65],
      [3.6, 0, 3.3, 1.3, 1],
      [1.45, 0, 3.3, 0.8, 0.85],
      [2.2, 0, 0.45, 0.9, 0.85],
      [1.6, 0, 1.1, 0.7, 0.75],
      [1.6, 0, 2.3, 0.8, 0.8],
    ]),
    windows: { left: false, back: false },
  }
}

function balcony(materials: HouseMaterials): RoomSet {
  const group = new Group()
  group.add(at(roundTable(materials, 0.38, 0.7), 2.3, 1.7))
  group.add(at(tableSetting(materials), 2.3, 1.7, 0.4, 0.725))
  group.add(at(stool(materials), 1.75, 1.5))
  group.add(at(stool(materials), 2.85, 1.95))
  group.add(at(raisedBed(materials, 0.42, 1.9, 0.4), 1.7, 3.5))
  return {
    group,
    places: places([
      [1.1, 0.41, 3.5, 0.5, 0.6],
      [1.7, 0.41, 3.5, 0.7, 0.6],
      [2.3, 0.41, 3.5, 0.5, 0.6],
      [0.6, 0, 0.8, 1.3, 1],
      [3.4, 0, 3.3, 0.9, 0.85],
      [0.6, 0, 2.0, 0.8, 0.8],
      [1.6, 0, 0.5, 0.7, 0.75],
      [3.5, 0, 2.4, 0.8, 0.8],
    ]),
    windows: { left: false, back: false },
  }
}

const SETS: Record<RoomKind, (materials: HouseMaterials) => RoomSet> = {
  living,
  bedroom,
  kitchen,
  bathroom,
  office,
  other,
  garden,
  balcony,
}

export function furnish(kind: RoomKind, materials: HouseMaterials): RoomSet {
  return SETS[kind](materials)
}
