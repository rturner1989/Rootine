import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { createOpening, LONGEST_OPENING, openingTimes } from '../../../src/scene/house/opening'

describe('openingTimes', () => {
  it('takes three quarters of a second for one room', () => {
    expect(openingTimes(1).total).toBeCloseTo(0.75)
  })

  it.each([1, 12, 30])('brings %i rooms in one after another, never longer than the longest opening', (roomCount) => {
    const { rooms, total } = openingTimes(roomCount)
    const starts = rooms.map((room) => room.start)

    expect(rooms).toHaveLength(roomCount)
    expect(total).toBeLessThanOrEqual(LONGEST_OPENING)
    expect(starts).toEqual([...starts].sort((first, second) => first - second))
    expect(new Set(starts).size).toBe(roomCount)
  })
})

function box() {
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  mesh.castShadow = true
  const group = new Group()
  group.add(mesh)
  return { group, mesh }
}

describe('createOpening', () => {
  it('lifts the shut house away as the rooms drop into place', () => {
    const shut = box()
    const rooms = [box(), box()]
    const opening = createOpening(
      shut.group,
      rooms.map((room) => room.group),
    )

    opening.pose(0)
    expect(shut.group.position.y).toBe(0)
    expect(opening.roomShare(0)).toBe(0)
    expect(rooms[0].group.position.y).toBeGreaterThan(0)

    opening.pose(0.45)
    expect(shut.group.position.y).toBeGreaterThan(0)
    expect(opening.roomShare(0)).toBeGreaterThan(opening.roomShare(1))

    opening.pose(opening.total)
    expect(rooms.map((room) => room.group.position.y)).toEqual([0, 0])
    expect([opening.roomShare(0), opening.roomShare(1)]).toEqual([1, 1])
  })

  it('leaves the ground bare while anything above it is see-through', () => {
    const shut = box()
    const opening = createOpening(shut.group, [box().group])

    opening.pose(0)
    expect(opening.groundShadow()).toBe(1)
    opening.pose(0.25)
    expect(opening.groundShadow()).toBe(0)
    expect(shut.mesh.castShadow).toBe(false)
    opening.pose(opening.total)
    expect(opening.groundShadow()).toBe(1)
  })

  it('puts everything back when it is dropped half-way', () => {
    const shut = box()
    const room = box()
    const originals = [shut.mesh.material, room.mesh.material]
    const opening = createOpening(shut.group, [room.group])
    opening.pose(0.4)
    expect(room.mesh.material).not.toBe(originals[1])

    opening.dispose()
    expect([shut.group.position.y, room.group.position.y]).toEqual([0, 0])
    expect([shut.mesh.material, room.mesh.material]).toEqual(originals)
    expect(shut.mesh.castShadow).toBe(true)
  })
})
