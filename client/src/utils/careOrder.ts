import type { Plant } from '../types/plant'

// Days past the date care was due: 0 is due today, null is nothing due. Reads
// care_due rather than the days alone, so a watering held for rain counts as
// nothing due. With both kinds due, the later one decides.
export function daysLate(plant: Plant): number | null {
  if (plant.care_due.length === 0) return null

  const daysUntil = { water: plant.days_until_water, feed: plant.days_until_feed }
  return Math.max(...plant.care_due.map((kind) => -(daysUntil[kind] ?? 0)))
}

export function isLate(plant: Plant): boolean {
  return (daysLate(plant) ?? 0) > 0
}

// Sort order: most days late first, then due today, then the rest, by name
// within each.
export function byCareNeeded(first: Plant, second: Plant): number {
  const lateness = (daysLate(second) ?? -1) - (daysLate(first) ?? -1)
  return lateness || first.nickname.localeCompare(second.nickname)
}
