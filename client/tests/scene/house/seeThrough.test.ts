import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PointLight } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createSeeThrough } from '../../../src/scene/house/seeThrough'

function roomWith(material: MeshStandardMaterial) {
  const room = new Group()
  const wall = new Mesh(new BoxGeometry(), material)
  const lamp = new PointLight()
  room.add(wall, lamp)
  return { room, wall, lamp }
}

const isDrawn = (mesh: Mesh) => mesh.layers.isEnabled(0)

describe('createSeeThrough', () => {
  it('fades one room without touching the material it shares, and gives it back once shown', () => {
    const shared = new MeshStandardMaterial()
    const { room, wall } = roomWith(shared)
    const fade = createSeeThrough(room, 1)

    fade.setShown(0.5)
    const worn = wall.material as MeshStandardMaterial
    expect(worn).not.toBe(shared)
    expect(worn).toMatchObject({ transparent: true, opacity: 0.5 })
    expect(shared).toMatchObject({ transparent: false, opacity: 1 })

    fade.setShown(1)
    expect(wall.material).toBe(shared)
    expect(wall.children).toHaveLength(0)
  })

  it('hides a room at nothing but leaves its lamps in the scene, so no material is rebuilt', () => {
    const { room, wall, lamp } = roomWith(new MeshStandardMaterial())
    const fade = createSeeThrough(room, 1)

    fade.setShown(0)
    expect(isDrawn(wall)).toBe(false)
    expect(lamp.visible).toBe(true)

    fade.setShown(0.2)
    expect(isDrawn(wall)).toBe(true)
  })

  it('fades a piece that arrived part-way, and one whose shape changed', () => {
    const { room, wall } = roomWith(new MeshStandardMaterial())
    const fade = createSeeThrough(room, 1)
    fade.setShown(0.2)
    const plant = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    room.add(plant)
    const reshaped = new BoxGeometry(2, 2, 2)
    wall.geometry = reshaped

    fade.setShown(0.4)
    expect(plant.material).toMatchObject({ transparent: true, opacity: 0.4 })
    expect((wall.children[0] as Mesh).geometry).toBe(reshaped)
  })

  it('lets go of its copies, never of the shared material', () => {
    const shared = new MeshStandardMaterial()
    const { room, wall } = roomWith(shared)
    const fade = createSeeThrough(room, 1)
    fade.setShown(0.5)
    const [copyFreed, sharedFreed] = [vi.fn(), vi.fn()]
    const copy = wall.material as MeshStandardMaterial
    copy.addEventListener('dispose', copyFreed)
    shared.addEventListener('dispose', sharedFreed)

    fade.dispose()
    expect(wall.material).toBe(shared)
    expect(copyFreed).toHaveBeenCalledOnce()
    expect(sharedFreed).not.toHaveBeenCalled()
  })
})
