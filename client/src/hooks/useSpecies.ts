import { queryOptions, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { speciesIndexResultSchema, speciesSchema } from '../types/species'

type SpeciesLookupFallback = {
  common_name: string
  scientific_name: string
  image_url: string
}

export function isSearchQuery(query: unknown): query is string {
  return typeof query === 'string' && query.trim().length >= 2
}

export function useSpeciesSearch(query: string) {
  const isSearching = isSearchQuery(query)
  const queryKey = isSearching ? queryKeys.species.search(query) : queryKeys.species.popular
  // placeholderData reuses previous results only within the same mode:
  // showing the popular list while a search fetch is in flight (or vice
  // versa) flashes unrelated data onto the screen mid-transition.
  return useQuery({
    queryKey,
    queryFn: () =>
      isSearching
        ? request(`/api/v1/species?q=${encodeURIComponent(query)}`, z.array(speciesIndexResultSchema))
        : request('/api/v1/species', z.array(speciesSchema)),
    placeholderData: (previousData, previousQuery) => {
      const previousWasSearching = previousQuery?.queryKey?.[1] === 'search'
      return previousWasSearching === isSearching ? previousData : undefined
    },
    staleTime: 1000 * 60 * 5,
  })
}

// One definition shared by the detail page and the card's press-time fetch,
// so the fetched entry is exactly the one the page reads.
export function speciesQuery(id: number) {
  return queryOptions({
    queryKey: queryKeys.species.detail(id),
    queryFn: () => request(`/api/v1/species/${id}`, speciesSchema),
  })
}

// For search results the catalogue hasn't cached yet. The endpoint fetches and
// persists the species, then returns the full record; `fallback` (name/image
// from the search summary) lets the page render even if Perenual is briefly
// unreachable.
function perenualLookupQuery(perenualId: string, fallback: SpeciesLookupFallback | null) {
  return {
    queryKey: queryKeys.species.perenual(perenualId),
    queryFn: () => {
      const params = new URLSearchParams({ perenual_id: perenualId, ...(fallback ?? {}) })
      return request(`/api/v1/species/lookup?${params}`, speciesSchema)
    },
  }
}

export function useSpecies(
  id?: number | string | null,
  {
    enabled = true,
    perenualId = null,
    fallback = null,
  }: { enabled?: boolean; perenualId?: string | null; fallback?: SpeciesLookupFallback | null } = {},
) {
  const query = perenualId ? perenualLookupQuery(perenualId, fallback) : speciesQuery(Number(id))
  const hasIdentifier = Boolean(perenualId || id)

  return useQuery({ ...query, enabled: enabled && hasIdentifier })
}
