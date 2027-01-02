import { Box3, type BufferGeometry, LineSegments, type Material, Mesh, PointLight } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { buildHouse, type HouseModel } from '../../../src/scene/house/builder'
import { SHOWN_LAYER } from '../../../src/scene/layers'
import type { HealthState } from '../../../src/types/plant'
import type { HouseRoom, RoomKind } from '../../../src/utils/house/rooms'
import { housePlant, houseRoom } from '../../helpers/house'

const KINDS: RoomKind[] = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'other']
const SHAPES = ['leafy', 'trailing', 'rosette', 'strappy', 'tree', 'fern', 'cactus', 'bushy'] as const
const PIECE_CAP = 400

function fullHouse(healthState: HealthState = 'thirsty'): HouseRoom[] {
  let plantId = 0
  return Array.from({ length: 14 }, (_, index) => {
    const outdoor = index >= 12
    let kind: RoomKind = KINDS[index % KINDS.length]
    if (outdoor) kind = index === 12 ? 'garden' : 'balcony'
    return houseRoom({
      id: index + 1,
      kind,
      outdoor,
      plants: Array.from({ length: 8 }, (_, spot) =>
        housePlant(++plantId, { shape: SHAPES[(index + spot) % SHAPES.length], healthState, personality: 'dramatic' }),
      ),
    })
  })
}

function count(model: HouseModel) {
  let meshes = 0
  let lines = 0
  let lights = 0
  model.object.traverse((child) => {
    if (child instanceof Mesh) meshes += 1
    if (child instanceof LineSegments) lines += 1
    if (child instanceof PointLight) lights += 1
  })
  return { meshes, lines, lights, pieces: meshes + lines }
}

describe('buildHouse', () => {
  it(`builds the full house without a graphics card, in fewer than ${PIECE_CAP} pieces`, () => {
    const model = buildHouse(fullHouse())

    expect(count(model).pieces).toBeLessThan(PIECE_CAP)
    expect(count(model).lights).toBeGreaterThan(0)
    expect(model.bounds.max.x).toBe(16)
    model.dispose()
  })

  it('leaves the walls an opened room would raise out of the drawing, under the floor', () => {
    const model = buildHouse(fullHouse())
    const raised = [...model.rooms.values()].map((room) => room.raised)

    expect(raised.some((group) => group.children.length > 0)).toBe(true)
    for (const group of raised) {
      const pieces = group.children.filter((child) => child instanceof Mesh || child instanceof LineSegments)
      expect(pieces.length).toBeLessThanOrEqual(2)
      expect(pieces.some((piece) => piece.layers.isEnabled(SHOWN_LAYER))).toBe(false)
      if (pieces.length > 0) expect(new Box3().setFromObject(group).max.y).toBeLessThan(-0.2)
    }
    model.dispose()
  })

  it('says nothing in the console about a house with no walls to raise', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const model = buildHouse([houseRoom({ id: 1, kind: 'balcony', outdoor: true })])

    expect(model.rooms.get(1)?.raised.children).toHaveLength(0)
    expect(error).not.toHaveBeenCalled()
    model.dispose()
    error.mockRestore()
  })

  it('draws an empty room with its furniture and no plants', () => {
    const empty = buildHouse([houseRoom({ id: 1, kind: 'living' })])
    const withPlant = buildHouse([houseRoom({ id: 1, kind: 'living', plants: [housePlant(9)] })])

    expect(count(empty).meshes).toBeGreaterThan(0)
    expect(count(withPlant).meshes - count(empty).meshes).toBe(2)
    empty.dispose()
    withPlant.dispose()
  })

  it('rebuilds nothing when given the same rooms again', () => {
    const rooms = fullHouse()
    const model = buildHouse(rooms)
    const before = model.object.children.map((child) => child.uuid)

    expect(model.update(structuredClone(rooms))).toBe('unchanged')
    expect(model.object.children.map((child) => child.uuid)).toEqual(before)
    model.dispose()
  })

  it('redraws only the plant whose health changed', () => {
    const rooms = fullHouse()
    const model = buildHouse(rooms)
    const leavesOf = () => {
      const geometries: BufferGeometry[] = []
      model.object.traverse((child) => {
        if (child instanceof Mesh) geometries.push(child.geometry)
      })
      return geometries
    }
    const before = leavesOf()
    const next = structuredClone(rooms)
    next[0].plants[0].look.healthState = 'thriving'

    expect(model.update(next)).toBe('postures')
    model.pose(1)
    const after = leavesOf()
    expect(after.filter((geometry, index) => geometry !== before[index])).toHaveLength(1)
    model.dispose()
  })

  it.each([
    ['a new room', (rooms: HouseRoom[]) => rooms.push(houseRoom({ id: 99 }))],
    ['a changed icon', (rooms: HouseRoom[]) => Object.assign(rooms[0], { kind: 'office' })],
  ])('asks for a new plan after %s', (_change, change) => {
    const rooms = fullHouse()
      .slice(0, 3)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 2) }))
    const model = buildHouse(rooms)
    const next = structuredClone(rooms)
    change(next)

    expect(model.update(next)).toBe('replan')
    model.dispose()
  })

  it('lets a watered plant shrink out and a newly due one grow in, keeping everyone else in their spot', () => {
    const rooms = fullHouse()
      .slice(0, 2)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 3) }))
    const model = buildHouse(rooms)
    const [watered, stays] = rooms[0].plants
    const where = model.plants.get(stays.id)?.base.clone()
    const next = structuredClone(rooms)
    next[0].plants = next[0].plants.filter((plant) => plant.id !== watered.id)
    next[0].plants.push(housePlant(500))

    expect(model.update(next)).toBe('postures')
    expect(model.plants.has(watered.id)).toBe(false)
    expect(model.plants.get(500)?.object.scale.x).toBeLessThan(0.01)
    model.pose(1)
    expect(model.plants.get(stays.id)?.base).toEqual(where)
    expect(model.plants.get(500)?.object.scale.x).toBeGreaterThan(0.5)
    const left: number[] = []
    model.object.traverse((child) => {
      if (child.userData.plantId === watered.id) left.push(child.id)
    })
    expect(left).toHaveLength(0)
    model.dispose()
  })

  it('draws the next due plant when a full room waters one, and never pops a shrinking plant back', () => {
    const rooms = fullHouse().slice(0, 1)
    const model = buildHouse(rooms)
    const [watered] = rooms[0].plants
    const next = structuredClone(rooms)
    next[0].plants = [...next[0].plants.slice(1), housePlant(900)]

    expect(model.update(next)).toBe('postures')
    expect(model.plants.has(900)).toBe(true)
    model.pose(0.5)
    const leaving: number[] = []
    model.object.traverse((child) => {
      if (child.userData.plantId === watered.id) leaving.push(child.scale.x)
    })
    model.pose(0)
    model.object.traverse((child) => {
      if (child.userData.plantId === watered.id) expect(child.scale.x).toBeLessThanOrEqual(leaving[0])
    })
    model.pose(1)
    model.dispose()
  })

  it('takes an opened room from five plants to eight and back on one plan, each that stays in its place', () => {
    const full = fullHouse()
    const housed = full.map((room) => ({ ...room, plants: room.plants.slice(3) }))
    const opened = housed.map((room, index) => (index === 0 ? full[0] : room))
    const model = buildHouse(housed)
    const placesOf = () => housed[0].plants.map(({ id }) => model.plants.get(id)?.base.toArray())
    const before = placesOf()

    expect(model.fits(opened)).toBe(true)
    expect(model.update(opened)).toBe('postures')
    model.pose(1)
    expect(placesOf()).toEqual(before)
    const spots = opened[0].plants.map(({ id }) => model.plants.get(id)?.base.toArray().join(','))
    expect(new Set(spots).size).toBe(8)
    expect(spots).not.toContain(undefined)
    expect(count(model).pieces).toBeLessThan(PIECE_CAP)

    expect(model.update(housed)).toBe('postures')
    model.pose(1)
    expect(placesOf()).toEqual(before)
    expect(model.fits(housed.slice(1))).toBe(false)
    model.dispose()
  })

  it('never puts two plants in one spot when a reshape and a newcomer arrive together', () => {
    const rooms = fullHouse()
      .slice(0, 1)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 2) }))
    const model = buildHouse(rooms)
    const next = structuredClone(rooms)
    const reshaped = next[0].plants[1]
    reshaped.look.shape = reshaped.look.shape === 'cactus' ? 'fern' : 'cactus'
    next[0].plants.unshift(housePlant(700))

    model.update(next)
    const spots = next[0].plants.map((plant) => model.plants.get(plant.id)?.base.toArray().join(','))
    expect(new Set(spots).size).toBe(spots.length)
    model.dispose()
  })

  it('carries an ease on from where the plant is when another change arrives, and ignores one that changes nothing', () => {
    const rooms = fullHouse('struggling')
      .slice(0, 1)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 2) }))
    const model = buildHouse(rooms)
    const id = rooms[0].plants[0].id
    const leaves = () => {
      const shapes: string[] = []
      model.plants.get(id)?.object.traverse((child) => {
        if (child instanceof Mesh)
          shapes.push(Array.from(child.geometry.getAttribute('position').array.slice(0, 30)).join(','))
      })
      return shapes.join('|')
    }
    const watered = structuredClone(rooms)
    watered[0].plants[0].look.healthState = 'thriving'
    model.update(watered)
    model.pose(0.5)
    const halfway = leaves()

    expect(model.update(structuredClone(watered))).toBe('unchanged')
    model.pose(0.5)
    expect(leaves()).toBe(halfway)

    const second = structuredClone(watered)
    second[0].plants[1].look.healthState = 'thriving'
    expect(model.update(second)).toBe('postures')
    model.pose(0)
    expect(leaves()).toBe(halfway)
    model.pose(1)
    model.dispose()
  })

  it('sends a plant that comes back mid-shrink to a free spot when its old one was taken', () => {
    const rooms = fullHouse()
      .slice(0, 2)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 2) }))
    const model = buildHouse(rooms)
    const moved = rooms[0].plants[0]
    const away = structuredClone(rooms)
    away[0].plants = away[0].plants.slice(1)
    away[1].plants.push(moved)
    model.update(away)
    const newcomer = structuredClone(away)
    newcomer[0].plants.push(housePlant(800))
    model.update(newcomer)
    const back = structuredClone(newcomer)
    back[1].plants = back[1].plants.filter((plant) => plant.id !== moved.id)
    back[0].plants.push(moved)
    model.update(back)

    const spots = back[0].plants.map((plant) => model.plants.get(plant.id)?.base.toArray().join(','))
    expect(new Set(spots).size).toBe(spots.length)
    model.dispose()
  })

  it('lets a newcomer take a spot once the plant that left it has been drawn again elsewhere', () => {
    const rooms = fullHouse()
      .slice(0, 2)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 7) }))
    const model = buildHouse(rooms)
    const [moved] = rooms[0].plants
    const away = structuredClone(rooms)
    away[0].plants = [...away[0].plants.slice(1), housePlant(810)]
    away[1].plants.push(moved)
    model.update(away)
    const back = structuredClone(away)
    back[1].plants = back[1].plants.filter((plant) => plant.id !== moved.id)
    back[0].plants.push(moved)
    model.update(back)
    const swapped = structuredClone(back)
    swapped[0].plants = [...swapped[0].plants.filter((plant) => plant.id !== 810), housePlant(811)]
    model.update(swapped)

    expect(model.plants.has(811)).toBe(true)
    model.dispose()
  })

  it('keeps the old spot for a plant that goes to another room and comes straight back', () => {
    const rooms = fullHouse()
      .slice(0, 2)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 7) }))
    const model = buildHouse(rooms)
    const [moved] = rooms[0].plants
    const home = model.plants.get(moved.id)?.base.clone()
    const away = structuredClone(rooms)
    away[0].plants = away[0].plants.slice(1)
    away[1].plants.push(moved)
    model.update(away)
    const back = structuredClone(away)
    back[1].plants = back[1].plants.filter((plant) => plant.id !== moved.id)
    back[0].plants.push(housePlant(820), moved)
    model.update(back)

    expect(model.plants.get(moved.id)?.base).toEqual(home)
    expect(model.plants.get(820)?.base).not.toEqual(home)
    model.dispose()
  })

  it('moves a plant between rooms and swaps a reshaped one in its own spot, without a new plan', () => {
    const rooms = fullHouse()
      .slice(0, 2)
      .map((room) => ({ ...room, plants: room.plants.slice(0, 2) }))
    const model = buildHouse(rooms)
    const next = structuredClone(rooms)
    const moved = next[0].plants.pop() as HouseRoom['plants'][number]
    next[1].plants.push(moved)
    const reshaped = next[0].plants[0]
    const spot = model.plants.get(reshaped.id)?.base.clone()
    reshaped.look.shape = reshaped.look.shape === 'cactus' ? 'fern' : 'cactus'

    expect(model.update(next)).toBe('postures')
    expect(model.plants.get(moved.id)?.roomId).toBe(next[1].id)
    expect(model.plants.get(reshaped.id)?.base).toEqual(spot)
    model.pose(1)
    model.dispose()
  })

  it('lists every material a room or plant can be drawn with, those no plant used yet included', () => {
    const rooms = [houseRoom({ id: 1, kind: 'living', plants: [housePlant(1, { healthState: 'thriving' })] })]
    const model = buildHouse(rooms)
    const next = structuredClone(rooms)
    next[0].plants[0].look.healthState = 'struggling'
    model.update(next)
    model.pose(1)

    const drawn = new Set<Material>()
    for (const room of model.rooms.values())
      room.group.traverse((child) => {
        const material = (child as Mesh).material as Material | Material[] | undefined
        if (material) for (const one of [material].flat()) drawn.add(one)
      })
    expect([...drawn].filter((material) => !model.materials.includes(material))).toEqual([])
    model.dispose()
  })

  it('frees every geometry and material it made', () => {
    const model = buildHouse(fullHouse().slice(0, 2))
    const geometries = new Set<BufferGeometry>()
    const materials = new Set<Material>()
    model.object.traverse((child) => {
      if (!(child instanceof Mesh || child instanceof LineSegments)) return

      geometries.add(child.geometry)
      for (const material of [child.material].flat()) materials.add(material)
    })
    const freed = [...geometries, ...materials].map((thing) => vi.spyOn(thing, 'dispose'))

    model.dispose()
    expect(freed.filter((spy) => spy.mock.calls.length === 0)).toHaveLength(0)
  })
})
