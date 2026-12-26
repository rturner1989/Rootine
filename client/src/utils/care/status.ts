import type { ScheduledCareKind } from '../../types/journal'
import type { Plant } from '../../types/plant'
import { pluralize } from '../pluralize'

export type UpcomingCare = { kind: ScheduledCareKind; days: number }

// The kinds care is scheduled for; the rest are only logged.
export const CARE_KINDS: readonly ScheduledCareKind[] = ['water', 'feed']

const CARE_LABELS: Record<ScheduledCareKind, string> = { water: 'Water', feed: 'Feed' }

export function daysUntil(plant: Plant, kind: ScheduledCareKind): number | null {
  return kind === 'water' ? plant.days_until_water : plant.days_until_feed
}

// The nearer care a day or more away. A due or held one is not upcoming.
export function upcomingCare(plant: Plant): UpcomingCare | null {
  return CARE_KINDS.reduce<UpcomingCare | null>((nearest, kind) => {
    const days = daysUntil(plant, kind)
    if (days === null || days < 1) return nearest
    if (nearest && nearest.days <= days) return nearest

    return { kind, days }
  }, null)
}

function dueLine(plant: Plant, kind: ScheduledCareKind): string {
  const late = -(daysUntil(plant, kind) ?? 0)
  return `${CARE_LABELS[kind]} · ${late > 0 ? `${pluralize(late, 'day')} overdue` : 'due today'}`
}

function bothDueLine(plant: Plant): string {
  const waterLate = -(plant.days_until_water ?? 0)
  const feedLate = -(plant.days_until_feed ?? 0)
  if (waterLate <= 0 && feedLate <= 0) return 'Water and feed · due today'
  if (feedLate > waterLate) return `Feed ${pluralize(feedLate, 'day')} overdue · water due`
  return `Water ${pluralize(waterLate, 'day')} overdue · feed due`
}

export function careLine(plant: Plant): string {
  if (plant.care_due.length > 1) return bothDueLine(plant)
  if (plant.care_due.length === 1) return dueLine(plant, plant.care_due[0])
  if (plant.left_to_rain) return 'Skipping water · rain expected'

  const next = upcomingCare(plant)
  if (!next) return 'Nothing scheduled yet'
  return `${CARE_LABELS[next.kind]} in ${pluralize(next.days, 'day')}`
}
