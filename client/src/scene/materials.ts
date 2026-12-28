import { DoubleSide, MeshStandardMaterial } from 'three'
import { COLOURS, type SceneColour } from './colours'

const PLANT_COLOURS = [
  'leaf',
  'leafDeep',
  'lime',
  'succulent',
  'succulentDeep',
  'cactus',
  'olive',
  'trunk',
  'dryLeaf',
  'terracotta',
  'soil',
] as const satisfies readonly SceneColour[]

export type PlantColour = (typeof PLANT_COLOURS)[number]
export type PlantMaterials = Record<PlantColour, MeshStandardMaterial>

// Card: one flat colour a side, no shine, and both sides of a cut-out show.
// The polygon offset keeps a face behind the cut-edge lines drawn on it.
export function paper(colour: SceneColour): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: COLOURS[colour],
    roughness: 1,
    metalness: 0,
    flatShading: true,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
}

// A set belongs to whoever asked for it, and is freed by them.
export function createPlantMaterials(): { materials: PlantMaterials; dispose: () => void } {
  const materials = Object.fromEntries(PLANT_COLOURS.map((colour) => [colour, paper(colour)])) as PlantMaterials
  return {
    materials,
    dispose: () => {
      for (const material of Object.values(materials)) material.dispose()
    },
  }
}
