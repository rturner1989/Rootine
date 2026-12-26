import { type HealthState, healthStateSchema } from '../../types/plant'
import { type Personality, type PlantShape, personalitySchema, plantShapeSchema } from '../../types/species'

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
