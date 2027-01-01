import {
  BoxGeometry,
  ExtrudeGeometry,
  Group,
  type Material,
  Mesh,
  type Object3D,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
} from 'three'
import type { HouseRoom, RoomKind } from '../../utils/house/rooms'
import { fence, glassRail, place, withEdges } from './furniture'
import type { HouseMaterials } from './materials'
import { furnish, type Place, type RoomSet } from './rooms'

// Turns rooms into one connected house, Sims-style, as seen from the house's
// camera before it is turned. Rooms are equal squares on a grid. Walls belong to
// the grid lines, so neighbours share one, and for any grid line "low" is the
// room on its lower x or z side and "high" the room on the other:
//
//   both there   inner wall: a low stub with a gap for its doorway
//   one there    outside wall: full height with a window where it faces away
//                from the camera, a low stub where it faces it, and a door gap
//                where it opens onto a balcony or garden
//
// A room opened on its own has its back walls at full height, so every room also
// has the parts its low ones lack, kept apart from its walls until then.
//
// Outdoor spaces sit in rows at the front, never walled, fenced or railed on
// every side that has no neighbour.

export const CELL = 4
const SLAB = 0.2
const THICKNESS = { outer: 0.12, inner: 0.08 }
const FULL_HEIGHT = 2.6
const STUB_HEIGHT = 0.45
const DOORWAY = { start: 2.8, width: 0.95, top: 2.1 }
const WINDOW = { start: 0.9, width: 1.8, bottom: 0.95, top: 2.15 }
const HANGING_HEIGHT = 2
const BOUNDARY_INSET = 0.08
// How far the raised parts travel to be gone under the floor slab.
export const RAISED_TRAVEL = FULL_HEIGHT + SLAB + 0.05
// A hair thinner than the low wall they slide through, so no two faces meet.
const RAISED_INSET = 0.005

// The flat direction from the house towards its camera, before any turn.
const TOWARD_CAMERA = [Math.SQRT1_2, Math.SQRT1_2] as const
const FACING_CAMERA = 0.1

// What the model needs of a room: nothing a person wrote or is due.
export type RoomToBuild = Pick<HouseRoom, 'id' | 'kind' | 'outdoor' | 'plants'>
type Cell = { room: RoomToBuild; column: number; row: number; set: RoomSet }
type Edge = {
  axis: 'x' | 'z'
  column: number
  row: number
  low: Cell | null
  high: Cell | null
  standing: number
  thickness: number
  inner: boolean
  opensOutdoors: boolean
}

export type PlannedRoom = {
  room: RoomToBuild
  parts: Group
  walls: Group
  raised: Group
  places: Place[]
}

export type Plan = { rooms: PlannedRoom[]; width: number; depth: number }

// Indoor rooms fill the grid row by row from the back, as square as it can be;
// outdoor spaces follow in rows at the front, at least two across.
export function gridCells(rooms: RoomToBuild[]): { room: RoomToBuild; column: number; row: number }[] {
  const indoor = rooms.filter((room) => !room.outdoor)
  const outdoor = rooms.filter((room) => room.outdoor)
  const columns = Math.max(1, Math.ceil(Math.sqrt(indoor.length)))
  const frontRow = Math.ceil(indoor.length / columns)
  const outdoorColumns = Math.max(columns, Math.min(outdoor.length, 2))
  return [
    ...indoor.map((room, index) => ({ room, column: index % columns, row: Math.floor(index / columns) })),
    ...outdoor.map((room, index) => ({
      room,
      column: index % outdoorColumns,
      row: frontRow + Math.floor(index / outdoorColumns),
    })),
  ]
}

// Where the empty plot stands (house doc §6.11): the first free cell of the
// indoor grid; beside its back row when the grid is full; behind the outdoor
// rows, where the house would be, when there is no indoor room.
export function plotCell(rooms: RoomToBuild[]): { column: number; row: number } {
  const indoor = rooms.filter((room) => !room.outdoor).length
  if (indoor === 0) return { column: 0, row: -1 }

  const columns = Math.max(1, Math.ceil(Math.sqrt(indoor)))
  if (indoor % columns === 0) return { column: columns, row: 0 }

  return { column: indoor % columns, row: Math.floor(indoor / columns) }
}

function accentFor(kind: RoomKind, materials: HouseMaterials): Material | null {
  const accents: Partial<Record<RoomKind, Material>> = {
    living: materials.accentLiving,
    bedroom: materials.accentBedroom,
    kitchen: materials.accentKitchen,
    bathroom: materials.accentBathroom,
    office: materials.accentOffice,
    other: materials.accentOffice,
  }
  return accents[kind] ?? null
}

function floorFor(kind: RoomKind, materials: HouseMaterials): Material {
  const floors: Partial<Record<RoomKind, Material>> = {
    kitchen: materials.tile,
    bathroom: materials.tile,
    garden: materials.grass,
    balcony: materials.deck,
  }
  return floors[kind] ?? materials.oak
}

type Opening = { start: number; width: number; bottom: number; top: number }

// A wall runs along local +x from 0 to length, y up from the floor, thickness
// along +z. `lift` carries the outline down past the floor so the wall also
// covers the edge of the floor slab.
function wallOutline(length: number, height: number, windows: Opening[], lift: number): Shape {
  const outline = new Shape()
  outline.moveTo(0, 0)
  outline.lineTo(length, 0)
  outline.lineTo(length, height + lift)
  outline.lineTo(0, height + lift)
  outline.closePath()
  for (const opening of windows) {
    const hole = new Path()
    hole.moveTo(opening.start, opening.bottom + lift)
    hole.lineTo(opening.start + opening.width, opening.bottom + lift)
    hole.lineTo(opening.start + opening.width, opening.top + lift)
    hole.lineTo(opening.start, opening.top + lift)
    hole.closePath()
    outline.holes.push(hole)
  }
  return outline
}

type WallPiece = {
  length: number
  height: number
  thickness: number
  windows?: Opening[]
  paint: Material | null
  roomSide: number
  lift?: number
}

// `roomSide` is +1 when the room that owns the paint is on the local +z side.
function wallPiece(materials: HouseMaterials, piece: WallPiece): Group {
  const { length, height, thickness, windows = [], paint, roomSide, lift = SLAB } = piece
  const group = new Group()
  const geometry = new ExtrudeGeometry(wallOutline(length, height, windows, lift), {
    depth: thickness,
    bevelEnabled: false,
  })
  geometry.translate(0, -lift, 0)
  group.add(withEdges(new Mesh(geometry, materials.wall), materials))
  if (!paint) return group

  const coat = new Mesh(new ShapeGeometry(wallOutline(length, height, windows, 0)), paint)
  coat.position.z = roomSide > 0 ? thickness + 0.004 : -0.004
  group.add(coat)
  return group
}

// A wall split around a doorway: a piece each side, and a lintel above where the
// wall is taller than the door. `bottom` is where the wall starts, for one that
// stands on top of another.
function wallAroundDoorway(
  materials: HouseMaterials,
  piece: WallPiece & { doorwayStart: number; bottom?: number },
): Group {
  const { length, height, doorwayStart, bottom = 0 } = piece
  const group = new Group()
  const before = wallPiece(materials, { ...piece, length: doorwayStart })
  const after = wallPiece(materials, { ...piece, length: length - doorwayStart - DOORWAY.width })
  before.position.y = bottom
  after.position.set(doorwayStart + DOORWAY.width, bottom, 0)
  group.add(before, after)

  const top = bottom + height
  if (top > DOORWAY.top) {
    const lintel = wallPiece(materials, { ...piece, length: DOORWAY.width, height: top - DOORWAY.top, lift: 0 })
    lintel.position.set(doorwayStart, DOORWAY.top, 0)
    group.add(lintel)
  }
  return group
}

function bar(material: Material, width: number, height: number, depth: number, x: number, y: number, z: number): Mesh {
  return place(new Mesh(new BoxGeometry(width, height, depth), material), x, y, z)
}

function doorFrame(materials: HouseMaterials, doorwayStart: number, thickness: number): Group {
  const group = new Group()
  const width = 0.07
  const depth = thickness + 0.05
  for (const x of [doorwayStart + width / 2, doorwayStart + DOORWAY.width - width / 2])
    group.add(bar(materials.woodDeep, width, DOORWAY.top, depth, x, DOORWAY.top / 2, thickness / 2))
  group.add(
    bar(
      materials.woodDeep,
      DOORWAY.width,
      width,
      depth,
      doorwayStart + DOORWAY.width / 2,
      DOORWAY.top - width / 2,
      thickness / 2,
    ),
  )
  return group
}

// Dark frame and glass in the opening; sill, rod and curtains on the room side.
function windowFill(materials: HouseMaterials, opening: Opening, thickness: number, roomSide: number): Group {
  const group = new Group()
  const frame = 0.06
  const height = opening.top - opening.bottom
  const middleX = opening.start + opening.width / 2
  const middleY = opening.bottom + height / 2
  const middleZ = thickness / 2
  const depth = thickness * 0.6
  const sill = materials.sill
  group.add(bar(sill, opening.width, frame, depth, middleX, opening.bottom + frame / 2, middleZ))
  group.add(bar(sill, opening.width, frame, depth, middleX, opening.top - frame / 2, middleZ))
  group.add(bar(sill, frame, height, depth, opening.start + frame / 2, middleY, middleZ))
  group.add(bar(sill, frame, height, depth, opening.start + opening.width - frame / 2, middleY, middleZ))
  group.add(bar(sill, frame, height, depth, middleX, middleY, middleZ))
  group.add(place(new Mesh(new PlaneGeometry(opening.width, height), materials.glass), middleX, middleY, middleZ))

  const inRoom = (roomSide > 0 ? thickness : 0) + roomSide * 0.07
  group.add(
    place(
      withEdges(bar(materials.wall, opening.width + 0.16, 0.04, 0.14, 0, 0, 0), materials),
      middleX,
      opening.bottom - 0.02,
      inRoom,
    ),
  )
  const rod = bar(materials.woodDeep, opening.width + 0.72, 0.028, 0.028, middleX, opening.top + 0.15, inRoom)
  group.add(rod)
  for (const curtainX of [opening.start - 0.2, opening.start + opening.width + 0.2]) {
    group.add(
      place(
        withEdges(bar(materials.cream, 0.32, 1.46, 0.07, 0, 0, 0), materials),
        curtainX,
        opening.bottom + 0.61,
        inRoom,
      ),
    )
  }
  return group
}

function edgesOf(cells: Cell[]): { edges: Edge[]; columns: number; rows: number } {
  const columns = Math.max(...cells.map((cell) => cell.column)) + 1
  const rows = Math.max(...cells.map((cell) => cell.row)) + 1
  const indoorAt = (column: number, row: number) =>
    cells.find((cell) => !cell.room.outdoor && cell.column === column && cell.row === row) ?? null
  const outdoorAt = (column: number, row: number) =>
    cells.some((cell) => cell.room.outdoor && cell.column === column && cell.row === row)
  const edges: Edge[] = []

  function consider(axis: 'x' | 'z', column: number, row: number, low: Cell | null, high: Cell | null) {
    if (!low && !high) return

    if (low && high) {
      edges.push({
        axis,
        column,
        row,
        low,
        high,
        standing: STUB_HEIGHT,
        thickness: THICKNESS.inner,
        inner: true,
        opensOutdoors: false,
      })
      return
    }
    const away = high ? -1 : 1
    const outward = axis === 'z' ? [away, 0] : [0, away]
    const facesCamera = outward[0] * TOWARD_CAMERA[0] + outward[1] * TOWARD_CAMERA[1] > FACING_CAMERA
    const beyondColumn = axis === 'z' && high ? column - 1 : column
    const beyondRow = axis === 'x' && high ? row - 1 : row
    const standing = facesCamera ? STUB_HEIGHT : FULL_HEIGHT
    edges.push({
      axis,
      column,
      row,
      low,
      high,
      standing,
      thickness: THICKNESS.outer,
      inner: false,
      opensOutdoors: outdoorAt(beyondColumn, beyondRow),
    })
  }

  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      if (row < rows) consider('z', column, row, indoorAt(column - 1, row), indoorAt(column, row))
      if (column < columns) consider('x', column, row, indoorAt(column, row - 1), indoorAt(column, row))
    }
  }
  return { edges, columns, rows }
}

function endsOf(edge: Edge): [string, string] {
  const start = `${edge.column},${edge.row}`
  const end = edge.axis === 'z' ? `${edge.column},${edge.row + 1}` : `${edge.column + 1},${edge.row}`
  return [start, end]
}

type Post = { size: number; height: number; edges: Edge[] }

// A post stands where walls meet, as thick as the thickest and as tall as the
// tallest wall standing there. Each wall stops short at it, so corners never overlap.
function postsOf(edges: Edge[]): Map<string, Post> {
  const posts = new Map<string, Post>()
  for (const edge of edges) {
    for (const key of endsOf(edge)) {
      const post = posts.get(key) ?? { size: 0, height: 0, edges: [] }
      post.size = Math.max(post.size, edge.thickness)
      post.height = Math.max(post.height, edge.standing)
      post.edges.push(edge)
      posts.set(key, post)
    }
  }
  return posts
}

// Furniture stands against a room's two back walls, so its set says whether
// those may take a window; nothing stands against the other two.
function takesWindow(edge: Edge, room: Cell): boolean {
  if (!edge.high) return true

  return edge.axis === 'z' ? room.set.windows.left : room.set.windows.back
}

// Where a wall stands and what it is made from, whichever part of it is built.
function layOut(edge: Edge, posts: Map<string, Post>, materials: HouseMaterials) {
  const [startKey, endKey] = endsOf(edge)
  const trimStart = (posts.get(startKey)?.size ?? 0) / 2
  const length = CELL - trimStart - (posts.get(endKey)?.size ?? 0) / 2
  const { thickness } = edge
  // Local +z of a wall along x is world +z. A wall along z is turned, so its
  // local +z is world -x.
  const highSide = edge.axis === 'x' ? 1 : -1
  const group = new Group()
  if (edge.axis === 'x') {
    group.position.set(edge.column * CELL + trimStart, 0, edge.row * CELL - thickness / 2)
  } else {
    group.rotation.y = -Math.PI / 2
    group.position.set(edge.column * CELL + thickness / 2, 0, edge.row * CELL + trimStart)
  }
  // The coloured wall is the back wall of the room on the high side, along x.
  const paint = edge.high && edge.axis === 'x' ? accentFor(edge.high.room.kind, materials) : null
  // Doorways sit at a fixed distance from the grid line, so a wall whose start
  // is trimmed for its post cuts its doorway that much nearer its start.
  const piece = { length, thickness, paint, doorwayStart: DOORWAY.start - trimStart }
  return { group, piece, highSide, trimStart }
}

function buildEdge(edge: Edge, posts: Map<string, Post>, materials: HouseMaterials): Group {
  const { group, piece, highSide, trimStart } = layOut(edge, posts, materials)
  const { thickness } = edge

  if (edge.inner) {
    group.add(wallAroundDoorway(materials, { ...piece, height: STUB_HEIGHT, roomSide: highSide }))
    return group
  }

  const room = edge.high ?? edge.low
  const roomSide = edge.high ? highSide : -highSide
  if (edge.opensOutdoors) {
    group.add(wallAroundDoorway(materials, { ...piece, height: edge.standing, roomSide }))
    return group
  }
  if (edge.standing === STUB_HEIGHT || !room) {
    group.add(wallPiece(materials, { ...piece, height: STUB_HEIGHT, roomSide }))
    return group
  }

  const opening = { start: WINDOW.start - trimStart, width: WINDOW.width, bottom: WINDOW.bottom, top: WINDOW.top }
  if (!takesWindow(edge, room)) {
    group.add(wallPiece(materials, { ...piece, height: FULL_HEIGHT, roomSide }))
    return group
  }

  group.add(wallPiece(materials, { ...piece, height: FULL_HEIGHT, roomSide, windows: [opening] }))
  group.add(windowFill(materials, opening, thickness, roomSide))
  return group
}

function boundariesOf(cell: Cell, cells: Cell[], materials: HouseMaterials): Group {
  const group = new Group()
  const taken = (column: number, row: number) => cells.some((other) => other.column === column && other.row === row)
  const boundary = cell.room.kind === 'balcony' ? glassRail : fence
  if (!taken(cell.column, cell.row - 1)) group.add(place(boundary(materials, CELL), 0, 0, BOUNDARY_INSET))
  if (!taken(cell.column, cell.row + 1)) group.add(place(boundary(materials, CELL), 0, 0, CELL - BOUNDARY_INSET))
  for (const [column, sideX] of [
    [cell.column - 1, BOUNDARY_INSET],
    [cell.column + 1, CELL - BOUNDARY_INSET],
  ]) {
    if (taken(column, cell.row)) continue

    const side = place(boundary(materials, CELL), sideX, 0, 0)
    side.rotation.y = -Math.PI / 2
    group.add(side)
  }
  return group
}

function rises(edge: Edge): boolean {
  return edge.standing < FULL_HEIGHT && edge.high !== null
}

function ownerOf(edge: Edge): Cell | null {
  return edge.high ?? edge.low
}

// What a room gains when it is opened: the upper part of each low back wall,
// with the pictures too tall for it as it stands, and a post wherever two of its
// walls would end short of one: an upper part over its own post, a whole one
// where the post is a neighbour's and leaves with it.
function buildRaised(
  cell: Cell,
  edges: Edge[],
  posts: Map<string, Post>,
  postOwners: Map<string, Cell | null>,
  pictures: Object3D[],
  materials: HouseMaterials,
): Group {
  const raised = new Group()
  if (cell.room.outdoor) return raised

  const own = edges.filter((edge) => ownerOf(edge) === cell)
  for (const edge of own.filter(rises)) {
    const { group, piece, highSide } = layOut(edge, posts, materials)
    const upper = wallAroundDoorway(materials, {
      ...piece,
      bottom: STUB_HEIGHT,
      height: FULL_HEIGHT - STUB_HEIGHT,
      thickness: edge.thickness - RAISED_INSET * 2,
      roomSide: highSide,
      lift: 0,
    })
    upper.position.z = RAISED_INSET
    group.add(upper, doorFrame(materials, piece.doorwayStart, edge.thickness))
    raised.add(group)
  }

  for (const key of new Set(own.flatMap(endsOf))) {
    const post = posts.get(key)
    if (!post) continue

    const reach = Math.max(
      ...own.filter((edge) => endsOf(edge).includes(key)).map((edge) => (rises(edge) ? FULL_HEIGHT : edge.standing)),
    )
    const isOwn = postOwners.get(key) === cell
    if (isOwn && post.height >= reach) continue

    const from = isOwn ? post.height : -SLAB
    const size = post.size - RAISED_INSET * 2
    const [column, row] = key.split(',').map(Number)
    const mesh = new Mesh(new BoxGeometry(size, reach - from, size), materials.wall)
    raised.add(place(withEdges(mesh, materials), column * CELL, (reach + from) / 2, row * CELL))
  }

  const hung = new Group()
  hung.position.set(cell.column * CELL, 0, cell.row * CELL)
  for (const picture of pictures) hung.add(picture)
  raised.add(hung)
  return raised
}

function standsFull(edge: Edge | undefined): boolean {
  return Boolean(edge && edge.standing >= HANGING_HEIGHT)
}

// `pictures` are those its low walls are too low for.
function buildParts(
  cell: Cell,
  edges: Edge[],
  cells: Cell[],
  materials: HouseMaterials,
): { parts: Group; pictures: Object3D[] } {
  const parts = new Group()
  parts.position.set(cell.column * CELL, 0, cell.row * CELL)
  if (cell.room.outdoor) parts.add(boundariesOf(cell, cells, materials))

  const hangingWalls = {
    left: edges.find((edge) => edge.high === cell && edge.axis === 'z'),
    back: edges.find((edge) => edge.high === cell && edge.axis === 'x'),
  }
  const pictures = cell.set.group.children.filter((item) => {
    const wall = item.userData.hangsOn as 'left' | 'back' | undefined
    return wall !== undefined && !standsFull(hangingWalls[wall])
  })
  for (const picture of pictures) cell.set.group.remove(picture)

  parts.add(
    place(
      withEdges(new Mesh(new BoxGeometry(CELL, SLAB, CELL), materials.slab), materials),
      CELL / 2,
      -SLAB / 2,
      CELL / 2,
    ),
  )
  const floor = new Mesh(new PlaneGeometry(CELL, CELL), floorFor(cell.room.kind, materials))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(CELL / 2, 0.002, CELL / 2)
  parts.add(floor, cell.set.group)
  return { parts, pictures }
}

export function planHouse(rooms: RoomToBuild[], materials: HouseMaterials): Plan {
  const cells: Cell[] = gridCells(rooms).map((cell) => ({ ...cell, set: furnish(cell.room.kind, materials) }))
  if (cells.length === 0) return { rooms: [], width: 0, depth: 0 }

  const { edges, columns, rows } = edgesOf(cells)
  const posts = postsOf(edges)
  const walls = new Map(cells.map((cell) => [cell, new Group()]))

  // A wall goes with the room whose back wall it is; an outside wall with its only room.
  for (const edge of edges) {
    const owner = ownerOf(edge)
    if (owner) walls.get(owner)?.add(buildEdge(edge, posts, materials))
  }
  // A corner post goes with the room whose back corner it is, else with the room
  // owning the tallest wall reaching it.
  const postOwners = new Map<string, Cell | null>()
  for (const [key, post] of posts) {
    const [column, row] = key.split(',').map(Number)
    const tallest = post.edges.find((edge) => edge.standing === post.height)
    const owner =
      cells.find((cell) => !cell.room.outdoor && cell.column === column && cell.row === row) ??
      tallest?.high ??
      tallest?.low ??
      null
    postOwners.set(key, owner)
    if (!owner) continue

    const mesh = new Mesh(new BoxGeometry(post.size, post.height + SLAB, post.size), materials.wall)
    walls.get(owner)?.add(place(withEdges(mesh, materials), column * CELL, (post.height - SLAB) / 2, row * CELL))
  }

  return {
    rooms: cells.map((cell) => {
      const { parts, pictures } = buildParts(cell, edges, cells, materials)
      return {
        room: cell.room,
        parts,
        walls: walls.get(cell) ?? new Group(),
        raised: buildRaised(cell, edges, posts, postOwners, pictures, materials),
        places: cell.set.places.map((spot) => ({
          ...spot,
          x: spot.x + cell.column * CELL,
          z: spot.z + cell.row * CELL,
        })),
      }
    }),
    width: columns * CELL,
    depth: rows * CELL,
  }
}
