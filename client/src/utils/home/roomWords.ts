import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { capitalise } from '../capitalise'
import { pluralize } from '../pluralize'

const NAME_LIST = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' })

export function roomFacts(space: Space, plantCount: number): string {
  const count = pluralize(plantCount, 'plant')
  if (space.category === 'outdoor') return `${count} · outdoors`
  return `${count} · ${capitalise(space.light_level)} light · ${space.humidity_level} humidity`
}

// For a room with plants waiting; each view has its own words for a quiet one.
export function waitingLine(waiting: Plant[]): string {
  const names = NAME_LIST.format(waiting.map((plant) => plant.nickname))
  return `${names} ${waiting.length === 1 ? 'is' : 'are'} waiting on you.`
}
