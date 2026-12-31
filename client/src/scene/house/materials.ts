import { Color, DoubleSide, LineBasicMaterial, type MeshStandardMaterial } from 'three'
import { COLOURS, type SceneColour } from '../colours'
import { paper } from '../materials'

const SURFACES = {
  wall: 'paper',
  oak: 'oak',
  tile: 'tile',
  grass: 'grass',
  deck: 'paperEdge',
  sill: 'paperEdge',
  slab: 'slab',
  stone: 'stone',
  wood: 'wood',
  woodDeep: 'woodDeep',
  cream: 'paperDeep',
  mustard: 'mustard',
  roof: 'mint',
  rug: 'mint',
  rugInner: 'paper',
  frame: 'controlEdge',
  pot: 'terracotta',
  soil: 'soil',
  sink: 'sink',
  accentLiving: 'accentLiving',
  accentBedroom: 'sky',
  accentKitchen: 'accentKitchen',
  accentBathroom: 'accentBathroom',
  accentOffice: 'mint',
} as const satisfies Record<string, SceneColour>

export type Surface = keyof typeof SURFACES

// A lamp's shade glows warm; its light is a real light beside it (furniture.ts).
const LAMP_SHADE_GLOW = 0.95

export type HouseMaterials = Record<Surface, MeshStandardMaterial> & {
  water: MeshStandardMaterial
  glass: MeshStandardMaterial
  lampShade: MeshStandardMaterial
  cutEdge: LineBasicMaterial
}

export function createHouseMaterials(): { materials: HouseMaterials; dispose: () => void } {
  const surfaces = Object.fromEntries(
    Object.entries(SURFACES).map(([surface, colour]) => [surface, paper(colour)]),
  ) as Record<Surface, MeshStandardMaterial>
  const water = paper('bathWater')
  const glass = paper('sky')
  glass.transparent = true
  glass.opacity = 0.7
  const lampShade = paper('paperDeep')
  lampShade.emissive = new Color(COLOURS.lampGlow)
  lampShade.emissiveIntensity = LAMP_SHADE_GLOW
  lampShade.side = DoubleSide
  const materials: HouseMaterials = {
    ...surfaces,
    water,
    glass,
    lampShade,
    cutEdge: new LineBasicMaterial({ color: COLOURS.cutEdge }),
  }
  return {
    materials,
    dispose: () => {
      for (const material of Object.values(materials)) material.dispose()
    },
  }
}
