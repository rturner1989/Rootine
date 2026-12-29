import type { ScheduledCareKind } from '../../types/journal'
import type { Plant } from '../../types/plant'
import { capitalise } from '../capitalise'
import { HEALTH_LOOK } from '../plant/health'
import { pluralize } from '../pluralize'
import { formatSpaceName } from '../spaceIcons'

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

function careState(plant: Plant, kind: ScheduledCareKind): string | null {
  const days = daysUntil(plant, kind)
  if (days === null) return null

  const word = kind === 'water' ? 'water' : 'feed'
  if (days < 0) return `${word} ${pluralize(-days, 'day')} overdue`
  if (days === 0) return `${word} due today`
  return `${word} in ${pluralize(days, 'day')}`
}

// The quick look's line: the health state in a word, then each care by itself,
// "Struggling · water 2 days overdue · feed in 9 days". A held watering says what
// the care line says; a plant never fed has no feed part; a plant never watered
// has the state word alone.
export function stateLine(plant: Plant): string {
  const state = HEALTH_LOOK[plant.health_state].label
  if (plant.days_until_water === null && !plant.left_to_rain) return state

  const water = plant.left_to_rain ? 'skipping water · rain expected' : careState(plant, 'water')
  return [state, water, careState(plant, 'feed')].filter(Boolean).join(' · ')
}

// "Swiss cheese plant · Living Room · Dramatic by nature"; with no species, the room alone.
export function whereLine(plant: Plant): string {
  const room = formatSpaceName(plant.space.name)
  if (!plant.species) return room

  return `${plant.species.common_name} · ${room} · ${capitalise(plant.species.personality)} by nature`
}
