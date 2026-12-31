import {
  Box3,
  Light,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  Vector3,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createShutHouse, SHUT_FRAME } from '../../../src/scene/house/shut'
import { VIEW_DIRECTION } from '../../../src/scene/light'

function meshesIn(object: Object3D): Mesh[] {
  const meshes: Mesh[] = []
  object.traverse((child) => {
    if (child instanceof Mesh) meshes.push(child)
  })
  return meshes
}

function looksOf(meshes: Mesh[]): string[] {
  return meshes.map((mesh) =>
    [mesh.material]
      .flat()
      .map((material) => {
        if (!(material instanceof MeshStandardMaterial)) return material.type

        return [material.color.getHexString(), material.emissive.getHexString(), material.emissiveIntensity].join(':')
      })
      .join('|'),
  )
}

describe('createShutHouse', () => {
  it('lights and darkens its window and nothing else, and carries no light of its own', () => {
    const shut = createShutHouse()
    const meshes = meshesIn(shut.stand)
    shut.setLit(true)
    const lit = looksOf(meshes)
    shut.setLit(false)
    const unlit = looksOf(meshes)

    expect(lit.filter((look, index) => look !== unlit[index])).toHaveLength(1)
    let lights = 0
    shut.stand.traverse((child) => {
      if (child instanceof Light) lights += 1
    })
    expect(lights).toBe(0)
    shut.dispose()
  })

  it('stands on the ground, whole inside the frame its picture and its place on the page are cut to', () => {
    const shut = createShutHouse()
    const bounds = new Box3().setFromObject(shut.stand)
    expect(bounds.min.y).toBeCloseTo(0)

    const camera = new OrthographicCamera()
    camera.position.copy(SHUT_FRAME.lookAt).add(VIEW_DIRECTION)
    camera.lookAt(SHUT_FRAME.lookAt)
    camera.updateMatrixWorld()
    for (const mesh of meshesIn(shut.stand)) {
      mesh.updateWorldMatrix(true, false)
      const points = mesh.geometry.getAttribute('position')
      for (let index = 0; index < points.count; index += 1) {
        const seen = new Vector3()
          .fromBufferAttribute(points, index)
          .applyMatrix4(mesh.matrixWorld)
          .applyMatrix4(camera.matrixWorldInverse)
        expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(SHUT_FRAME.half)
      }
    }
    shut.dispose()
  })

  it('frees every geometry and material it made', () => {
    const shut = createShutHouse()
    const freed = vi.fn()
    let owned = 0
    const materials = new Set<unknown>()
    shut.stand.traverse((child) => {
      if (!(child instanceof Mesh || child instanceof LineSegments)) return

      child.geometry.addEventListener('dispose', freed)
      owned += 1
      for (const material of [child.material].flat()) {
        if (materials.has(material)) continue

        materials.add(material)
        material.addEventListener('dispose', freed)
        owned += 1
      }
    })

    shut.dispose()
    expect(freed).toHaveBeenCalledTimes(owned)
  })
})
