// House search returns spaces. A space matches the query if its own
// name matches, OR if it contains a plant whose nickname or species
// matches. Plant matches surface their parent space — there's no
// dedicated plants page yet (Phase 2), so the space is the canonical
// landing point for any match on the House screen.

import type { Plant } from '../types/plant'
import type { Space } from '../types/space'

export function spaceMatchesQuery(space: Space, plants: Plant[], query?: string | null): boolean {
  if (!query) return true
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  if (space.name?.toLowerCase().includes(needle)) return true
  return plants.some(
    (plant) =>
      plant.space?.id === space.id &&
      (plant.nickname?.toLowerCase().includes(needle) || plant.species?.common_name?.toLowerCase().includes(needle)),
  )
}
