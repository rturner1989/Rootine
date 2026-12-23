import { queryOptions, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { speciesIndexResultSchema, speciesSchema } from '../types/species'

export function isSearchQuery(query: unknown): query is string {
  return typeof query === 'string' && query.trim().length >= 2
}

export function useSpeciesSearch(query: string, { enabled = true }: { enabled?: boolean } = {}) {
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
    enabled,
    placeholderData: (previousData, previousQuery) => {
      const previousWasSearching = previousQuery?.queryKey[1] === 'search'
      return previousWasSearching === isSearching ? previousData : undefined
    },
    staleTime: 1000 * 60 * 5,
  })
}

// Species the app already holds, never the plant database: the one species
// search that may run as someone types in search everything.
export function useLocalSpeciesSearch(query: string) {
  return useQuery({
    queryKey: queryKeys.species.local(query),
    queryFn: () => request(`/api/v1/species?q=${encodeURIComponent(query)}&scope=local`, z.array(speciesSchema)),
    enabled: isSearchQuery(query),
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

// For search results the catalogue hasn't cached yet: the endpoint fetches and
// saves the species, then returns the full record.
export function lookupSpecies(perenualId: number | string) {
  return request(`/api/v1/species/lookup?perenual_id=${encodeURIComponent(perenualId)}`, speciesSchema)
}

function perenualLookupQuery(perenualId: string) {
  return {
    queryKey: queryKeys.species.perenual(perenualId),
    queryFn: () => lookupSpecies(perenualId),
  }
}

export function useSpecies(
  id?: number | string | null,
  { enabled = true, perenualId = null }: { enabled?: boolean; perenualId?: string | null } = {},
) {
  const query = perenualId ? perenualLookupQuery(perenualId) : speciesQuery(Number(id))
  const hasIdentifier = Boolean(perenualId || id)

  return useQuery({ ...query, enabled: enabled && hasIdentifier })
}
