import { type BufferGeometry, type Group, Mesh } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createPlantMaterials } from '../../../src/scene/materials'
import { postureFor } from '../../../src/scene/plant/posture'
import { createPlant } from '../../../src/scene/plant/shapes'
import { healthStateSchema } from '../../../src/types/plant'
import { personalitySchema, plantShapeSchema } from '../../../src/types/species'

const SIZE = { height: 1, hang: 0.2 }
const postures = healthStateSchema.options.flatMap((state) =>
  personalitySchema.options.map((nature) => postureFor(state, nature)),
)

function meshesOf(object: Group): Mesh[] {
  const meshes: Mesh[] = []
  object.traverse((child) => {
    if (child instanceof Mesh) meshes.push(child)
  })
  return meshes
}

describe('createPlant', () => {
  it.each(plantShapeSchema.options)('builds a %s in every posture without a graphics card', (shape) => {
    const { materials, dispose } = createPlantMaterials()
    const plant = createPlant(shape, materials, SIZE)

    for (const posture of postures) {
      plant.setPosture(posture)
      const meshes = meshesOf(plant.object)
      expect(meshes.length).toBeGreaterThan(2)
      for (const mesh of meshes) expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(0)
    }

    plant.dispose()
    dispose()
  })

  it('draws a dropped piece only for a posture that has one', () => {
    const { materials } = createPlantMaterials()
    const plant = createPlant('cactus', materials, SIZE)

    plant.setPosture(postureFor('thirsty', 'chill'))
    const without = meshesOf(plant.object).length
    plant.setPosture(postureFor('thirsty', 'dramatic'))

    expect(meshesOf(plant.object).length).toBe(without + 1)
  })

  it('frees the old leaves on a redraw, and everything on dispose', () => {
    const { materials } = createPlantMaterials()
    const plant = createPlant('leafy', materials, SIZE)
    plant.setPosture(postureFor('thriving', 'chill'))
    const before = meshesOf(plant.object).map((mesh) => mesh.geometry)
    const freed = new Set<BufferGeometry>()
    for (const geometry of before) vi.spyOn(geometry, 'dispose').mockImplementation(() => freed.add(geometry))

    plant.setPosture(postureFor('struggling', 'chill'))
    const pot = before.slice(0, 2)
    expect(before.slice(2).every((geometry) => freed.has(geometry))).toBe(true)
    expect(pot.some((geometry) => freed.has(geometry))).toBe(false)

    plant.dispose()
    expect(pot.every((geometry) => freed.has(geometry))).toBe(true)
  })
})
