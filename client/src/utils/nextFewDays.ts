import type { ScheduledCareKind } from '../types/journal'
import type { Plant } from '../types/plant'
import { parseLocalDate } from './dateInput'

export type RowKey = 'overdue' | number

export type CareChip = {
  plant: Plant
  care: ScheduledCareKind[]
  isLeftToRain: boolean
  daysLate: number
}

export type DayRow = { key: RowKey; label: string; chips: CareChip[] }

export type DoneChip = { row: 'overdue' | 0; chip: CareChip }

const KINDS: ScheduledCareKind[] = ['water', 'feed']
const LAST_DAY = 6
const LATER_ROWS = 4

function daysUntil(plant: Plant, kind: ScheduledCareKind): number | null {
  return kind === 'water' ? plant.days_until_water : plant.days_until_feed
}

// As an instant: the API writes times in the account's zone, so the same moment
// is a different string once that zone changes.
function lastCaredAt(plant: Plant, kind: ScheduledCareKind): number {
  const caredAt = kind === 'water' ? plant.last_watered_at : plant.last_fed_at
  return caredAt ? Date.parse(caredAt) : 0
}

// Where one care goes. The first two answers come from the server's own
// verdict, not the day count: a watering held for rain can be days past its
// date without being late.
function rowFor(plant: Plant, kind: ScheduledCareKind): RowKey | null {
  if (kind === 'water' && plant.left_to_rain) return 0

  const days = daysUntil(plant, kind)
  if (days === null) return null
  if (plant.care_due.includes(kind)) return days < 0 ? 'overdue' : 0
  if (days < 1 || days > LAST_DAY) return null
  return days
}

function chipFor(plant: Plant, key: RowKey): CareChip | null {
  const placed = KINDS.filter((kind) => rowFor(plant, kind) === key)
  if (placed.length === 0) return null

  const isLeftToRain = key === 0 && plant.left_to_rain
  const care = isLeftToRain ? placed.filter((kind) => kind !== 'water') : placed
  const daysLate = key === 'overdue' ? Math.max(...care.map((kind) => -(daysUntil(plant, kind) ?? 0))) : 0
  return { plant, care, isLeftToRain, daysLate }
}

export function byLateness(first: CareChip, second: CareChip): number {
  return second.daysLate - first.daysLate || first.plant.nickname.localeCompare(second.plant.nickname)
}

function chipsFor(plants: Plant[], key: RowKey): CareChip[] {
  return plants
    .map((plant) => chipFor(plant, key))
    .filter((chip) => chip !== null)
    .sort(byLateness)
}

function rowLabel(key: RowKey, today: string): string {
  if (key === 'overdue') return 'Overdue'
  if (key === 0) return 'Today'
  if (key === 1) return 'Tomorrow'

  const date = parseLocalDate(today)
  date.setDate(date.getDate() + key)
  return date.toLocaleDateString('en-GB', { weekday: 'long' })
}

// The week's care by day, each care once, on its next date.
export function nextFewDays(plants: Plant[], today: string): DayRow[] {
  const row = (key: RowKey): DayRow => ({ key, label: rowLabel(key, today), chips: chipsFor(plants, key) })
  const hasChips = ({ chips }: DayRow) => chips.length > 0

  const current = [row('overdue'), row(0)].filter(hasChips)
  const later = Array.from({ length: LAST_DAY }, (_, index) => row(index + 1)).filter(hasChips)
  return [...current, ...later.slice(0, LATER_ROWS)]
}

// Chips that left Overdue or Today because their care was done: the plant is
// still here and that care was last given more recently. The next date moving on
// proves nothing, as a change to the room's light reschedules its plants too.
export function finishedChips(before: Plant[], after: Plant[]): DoneChip[] {
  return (['overdue', 0] as const).flatMap((row) =>
    chipsFor(before, row)
      .filter((chip) => {
        const plant = after.find(({ id }) => id === chip.plant.id)
        if (!plant || chipFor(plant, row)) return false

        return KINDS.some((kind) => {
          if (rowFor(chip.plant, kind) !== row) return false
          return lastCaredAt(plant, kind) > lastCaredAt(chip.plant, kind)
        })
      })
      .map((chip) => ({ row, chip })),
  )
}
