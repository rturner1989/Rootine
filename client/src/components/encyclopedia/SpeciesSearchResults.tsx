import { isSearchQuery, useSpeciesSearch } from '../../hooks/useSpecies'
import Skeleton from '../ui/Skeleton'
import SpeciesGrid from './SpeciesGrid'
import SpeciesGridSkeleton from './SpeciesGridSkeleton'

export type SpeciesSearchResultsProps = {
  query: string
  settledQuery: string
}

// Search results for the Encyclopedia: local catalogue first, then Perenual,
// in the same SpeciesGrid the browse view uses, so a result opens the same
// species page.
//
// Only the settled query is searched. This mounts part-way through a word, so
// a pause kept in here would start with whatever had been typed so far and
// spend one of Perenual's 100 daily calls on "fe".
export default function SpeciesSearchResults({ query, settledQuery }: SpeciesSearchResultsProps) {
  const { data: results = [], isPending } = useSpeciesSearch(settledQuery, { enabled: isSearchQuery(settledQuery) })

  if (isPending || query.trim() !== settledQuery) {
    return (
      <Skeleton.Region label="Searching species…">
        <SpeciesGridSkeleton count={4} />
      </Skeleton.Region>
    )
  }

  if (results.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-ink-soft">No species match “{settledQuery}”.</p>
  }

  return <SpeciesGrid species={results} />
}
