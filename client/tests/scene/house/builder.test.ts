import { type BufferGeometry, LineSegments, type Material, Mesh, PointLight } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { buildHouse, type HouseModel } from '../../../src/scene/house/builder'
import type { HealthState } from '../../../src/types/plant'
import type { HouseRoom, RoomKind } from '../../../src/utils/house'

const KINDS: RoomKind[] = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'other']
const SHAPES = ['leafy', 'trailing', 'rosette', 'strappy', 'tree', 'fern', 'cactus', 'bushy'] as const
const PIECE_CAP = 400

function fullHouse(healthState: HealthState = 'thirsty'): HouseRoom[] {
  let plantId = 0
  return Array.from({ length: 14 }, (_, index) => {
    const outdoor = index >= 12
    let kind: RoomKind = KINDS[index % KINDS.length]
    if (outdoor) kind = index === 12 ? 'garden' : 'balcony'
    return {
      id: index + 1,
      kind,
      outdoor,
      plants: Array.from({ length: 8 }, (_, spot) => ({
        id: ++plantId,
        look: { shape: SHAPES[(index + spot) % SHAPES.length], healthState, personality: 'dramatic' as const },
      })),
    }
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

  it('draws an empty room with its furniture and no plants', () => {
    const empty = buildHouse([{ id: 1, kind: 'living', outdoor: false, plants: [] }])
    const withPlant = buildHouse([
      {
        id: 1,
        kind: 'living',
        outdoor: false,
        plants: [{ id: 9, look: { shape: 'fern', healthState: 'thriving', personality: 'chill' } }],
      },
    ])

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
    const after = leavesOf()
    expect(after.filter((geometry, index) => geometry !== before[index])).toHaveLength(1)
    model.dispose()
  })

  it.each([
    ['a new room', (rooms: HouseRoom[]) => rooms.push({ id: 99, kind: 'other', outdoor: false, plants: [] })],
    ['a changed icon', (rooms: HouseRoom[]) => Object.assign(rooms[0], { kind: 'office' })],
    [
      'a plant moved between rooms',
      (rooms: HouseRoom[]) => rooms[1].plants.push(rooms[0].plants.pop() as HouseRoom['plants'][number]),
    ],
    ['a plant of a new shape', (rooms: HouseRoom[]) => Object.assign(rooms[0].plants[0].look, { shape: 'cactus' })],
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
