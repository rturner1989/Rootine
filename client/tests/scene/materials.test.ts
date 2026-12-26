import { DoubleSide } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { COLOURS } from '../../src/scene/colours'
import { createPlantMaterials } from '../../src/scene/materials'

describe('createPlantMaterials', () => {
  it('makes flat, shineless card that shows both sides, in the scene colours', () => {
    const { materials } = createPlantMaterials()

    expect(`#${materials.terracotta.color.getHexString()}`).toBe(COLOURS.terracotta)
    for (const material of Object.values(materials)) {
      expect(material.roughness).toBe(1)
      expect(material.metalness).toBe(0)
      expect(material.flatShading).toBe(true)
      expect(material.side).toBe(DoubleSide)
    }
  })

  it('gives each caller its own set, and frees only that set', () => {
    const first = createPlantMaterials()
    const second = createPlantMaterials()
    const firstFreed = Object.values(first.materials).map((material) => vi.spyOn(material, 'dispose'))
    const secondFreed = Object.values(second.materials).map((material) => vi.spyOn(material, 'dispose'))

    expect(first.materials.leaf).not.toBe(second.materials.leaf)
    first.dispose()

    expect(firstFreed.every((spy) => spy.mock.calls.length === 1)).toBe(true)
    expect(secondFreed.some((spy) => spy.mock.calls.length > 0)).toBe(false)
  })
})
