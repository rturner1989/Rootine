import { type HealthState, healthStateSchema, type Plant } from '../../types/plant'
import { type Personality, type PlantShape, personalitySchema, plantShapeSchema } from '../../types/species'
import { PICTURE_VERSION } from './pictureVersion'

export type PlantLook = { shape: PlantShape; healthState: HealthState; personality: Personality }

// Thriving looks the same for every nature, so it has one picture per shape
// and its name leaves the nature out.
const UNIFORM_STATE: HealthState = 'thriving'
const UNIFORM_NATURE: Personality = 'chill'

export const PLANT_LOOKS: PlantLook[] = plantShapeSchema.options.flatMap((shape) =>
  healthStateSchema.options.flatMap((healthState): PlantLook[] => {
    if (healthState === UNIFORM_STATE) return [{ shape, healthState, personality: UNIFORM_NATURE }]

    return personalitySchema.options.map((personality) => ({ shape, healthState, personality }))
  }),
)

export function pictureName({ shape, healthState, personality }: PlantLook): string {
  if (healthState === UNIFORM_STATE) return `${shape}-${healthState}`

  return `${shape}-${healthState}-${personality}`
}

// A plant with no species is drawn as the commonest form, in the calmest nature.
const NO_SPECIES_SHAPE: PlantShape = 'leafy'
const NO_SPECIES_NATURE: Personality = 'chill'

export function plantLook(plant: Plant): PlantLook {
  const healthState = plant.health_state
  if (!plant.species) return { shape: NO_SPECIES_SHAPE, healthState, personality: NO_SPECIES_NATURE }

  return { shape: plant.species.shape, healthState, personality: plant.species.personality }
}

export function lookUrl(look: PlantLook): string {
  return `/plants/${pictureName(look)}.webp?v=${PICTURE_VERSION}`
}

export function pictureUrl(plant: Plant): string {
  return lookUrl(plantLook(plant))
}
