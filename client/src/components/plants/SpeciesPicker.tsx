import { useState } from 'react'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { isSearchQuery, useSpeciesSearch } from '../../hooks/useSpecies'
import type { SpeciesIndexResult } from '../../types/species'
import TextInput from '../form/TextInput'
import Tile from '../form/Tile'
import EmptyState from '../ui/EmptyState'
import Skeleton from '../ui/Skeleton'

const EMPTY_RESULTS: SpeciesIndexResult[] = []
const TILE_PLACEHOLDERS = [1, 2, 3, 4]

function speciesKey(species: SpeciesIndexResult): number | string {
  return species.id ?? species.perenual_id ?? species.common_name ?? ''
}

export type SpeciesPickerProps = {
  onPick: (species: SpeciesIndexResult) => void
  actionLabel?: string
  autoFocus?: boolean
}

export default function SpeciesPicker({ onPick, actionLabel = 'pick', autoFocus = false }: SpeciesPickerProps) {
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query, 300)
  const isSearching = isSearchQuery(debouncedQuery)
  const { data: results = EMPTY_RESULTS, isLoading } = useSpeciesSearch(debouncedQuery)

  const modeChanging = isSearchQuery(query) !== isSearching
  const visibleResults = modeChanging ? EMPTY_RESULTS : results
  const loading = isLoading || query !== debouncedQuery

  function renderResults() {
    if (loading && visibleResults.length === 0) {
      return (
        <Skeleton.Region label="Searching species…" className="flex flex-col gap-2.5">
          <Skeleton variant="line" className="h-2.5 w-36" />
          <div className="grid grid-cols-2 gap-2">
            {TILE_PLACEHOLDERS.map((placeholder) => (
              <Skeleton key={placeholder} className="h-[62px]" />
            ))}
          </div>
        </Skeleton.Region>
      )
    }
    if (visibleResults.length === 0 && isSearching) {
      return (
        <EmptyState
          variant="inline"
          tone="sky"
          icon={<span>🔍</span>}
          title={
            <>
              We couldn't find <em className="italic">"{debouncedQuery}"</em>
            </>
          }
          description="Try a different name, or browse popular species below."
        />
      )
    }
    return (
      <div className="text-left">
        <p className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-ink-soft mb-2.5">
          {isSearching ? `Results · tap to ${actionLabel}` : `Popular · tap to ${actionLabel}`}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {visibleResults.map((species) => (
            <Tile key={speciesKey(species)} size="card" onClick={() => onPick(species)}>
              <div className="min-w-0">
                <div className="text-sm font-bold text-ink truncate">{species.common_name}</div>
                {species.scientific_name && (
                  <div className="font-display italic text-xs text-ink-soft truncate">{species.scientific_name}</div>
                )}
              </div>
            </Tile>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <TextInput
        label="Search species"
        labelHidden
        type="search"
        placeholder="Search species…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoFocus={autoFocus}
      />
      <div>{renderResults()}</div>
    </div>
  )
}
