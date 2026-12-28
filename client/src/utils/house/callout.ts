import type { Plant } from '../../types/plant'
import { daysLate } from '../care/order'
import { HEALTH_LOOK } from '../plant/health'
import { pluralize } from '../pluralize'

export type CalloutLook = 'overdue' | 'due'
export type Callout = { words: string; look: CalloutLook }

// What a plant's callout on the house says, after its name, and its colour,
// reading only care in care_due, so a watering left to the rain never reads as
// overdue (house doc §11, step 3). Only plants with care due are on the house.
export function calloutOf(plant: Plant): Callout | null {
  if (plant.care_due.length === 0) return null

  const late = daysLate(plant) ?? 0
  if (late > 0) return { words: `${pluralize(late, 'day')} overdue`, look: 'overdue' }

  const isWaterDue = plant.care_due.includes('water')
  const isFeedDue = plant.care_due.includes('feed')
  if (isWaterDue && isFeedDue) return { words: 'water and feed today', look: 'due' }
  if (isWaterDue) return { words: 'water today', look: 'due' }
  return { words: 'feed today', look: 'due' }
}

// What a screen reader hears for a plant's button on the house, in the tile's
// pattern: "Penny, thriving", or with its callout, "Monty, struggling, 2 days overdue".
export function plantButtonName(plant: Plant): string {
  const name = `${plant.nickname}, ${HEALTH_LOOK[plant.health_state].label.toLowerCase()}`
  const callout = calloutOf(plant)
  return callout ? `${name}, ${callout.words}` : name
}
