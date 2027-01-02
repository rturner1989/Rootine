import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'
import { faHouse, faLeaf, faMagnifyingGlass, faRotateRight, faSeedling } from '@fortawesome/free-solid-svg-icons'
import { useLocation, useNavigate } from 'react-router-dom'
import type { Plant } from '../types/plant'
import type { Space, SpaceCategory } from '../types/space'
import type { Species } from '../types/species'
import { plantAddress, roomAddress, roomIdIn } from '../utils/address'
import { byCareNeeded } from '../utils/care/order'
import { inHouseOrder } from '../utils/house/rooms'
import { PAGES, SEARCH_ACTIONS, SEARCH_PAGES } from '../utils/searchEntries'
import { formatSpaceName, getSpaceGlyph } from '../utils/spaceIcons'
import { useAddPlant } from './useAddPlant'
import { useAddSpace } from './useAddSpace'
import { useDebouncedValue } from './useDebouncedValue'
import { usePlants } from './usePlants'
import { useSpaces } from './useSpaces'
import { isSearchQuery, useLocalSpeciesSearch } from './useSpecies'

const PLANTS_WITHOUT_QUERY = 3
const PLANTS_WITH_QUERY = 6
const CATEGORY_LABELS: Record<SpaceCategory, string> = { indoor: 'Indoor', outdoor: 'Outdoor' }

// `isRetry` marks a failed group's "Try again" row: it isn't something found,
// and choosing it leaves the search open.
export type SearchResult = {
  id: string
  title: string
  detail: string
  icon: IconDefinition
  isRetry?: boolean
  choose: () => void
}

// The last group has no label: it holds the row that searches further instead
// of matching.
export type SearchGroup = {
  label: string | null
  isLoading: boolean
  results: SearchResult[]
}

type ListQuery<Item> = {
  data: Item[] | undefined
  isError: boolean
  refetch: () => unknown
}

function recordGroup<Item>(
  label: string,
  { data, isError, refetch }: ListQuery<Item>,
  toResults: (items: Item[]) => SearchResult[],
): SearchGroup {
  if (data) return { label, isLoading: false, results: toResults(data) }
  if (!isError) return { label, isLoading: true, results: [] }

  const retry = {
    id: `retry-${label}`,
    title: `Couldn't load ${label.toLowerCase()}`,
    detail: 'Try again',
    icon: faRotateRight,
    isRetry: true,
    choose: refetch,
  }
  return { label, isLoading: false, results: [retry] }
}

export function useSearchGroups(query: string): SearchGroup[] {
  const navigate = useNavigate()
  const location = useLocation()
  const { open: openAddPlant } = useAddPlant()
  const { open: openAddSpace } = useAddSpace()
  const typed = query.trim()
  const settled = useDebouncedValue(typed)
  const plantsQuery = usePlants()
  const spacesQuery = useSpaces()
  const speciesQuery = useLocalSpeciesSearch(settled)

  const needle = typed.toLowerCase()
  const matches = (...texts: (string | null | undefined)[]) =>
    texts.some((text) => text?.toLowerCase().includes(needle))

  function plantResults(plants: Plant[]): SearchResult[] {
    return plants
      .filter((plant) => matches(plant.nickname, plant.species?.common_name))
      .sort(byCareNeeded)
      .slice(0, needle ? PLANTS_WITH_QUERY : PLANTS_WITHOUT_QUERY)
      .map((plant) => ({
        id: `plant-${plant.id}`,
        title: plant.nickname,
        detail: plant.species?.common_name ?? formatSpaceName(plant.space.name),
        icon: faSeedling,
        choose: () => navigate(plantAddress(plant.id)),
      }))
  }

  // The room already open is the same entry again, with what it was marked with.
  function goToRoom({ id }: Space) {
    const isHere = roomIdIn(location.pathname) === id && location.search === ''
    navigate(roomAddress(id), isHere ? { replace: true, state: location.state } : undefined)
  }

  function roomResults(spaces: Space[]): SearchResult[] {
    return spaces
      .filter((space) => matches(space.name))
      .map((space) => ({
        id: `room-${space.id}`,
        title: formatSpaceName(space.name),
        detail: CATEGORY_LABELS[space.category],
        icon: getSpaceGlyph(space.icon),
        choose: () => goToRoom(space),
      }))
  }

  function speciesResults(speciesList: Species[]): SearchResult[] {
    return speciesList.map((species) => ({
      id: `species-${species.id}`,
      title: species.common_name,
      detail: species.scientific_name ?? 'Species',
      icon: faLeaf,
      choose: () => navigate(`/encyclopedia/species/${species.id}`),
    }))
  }

  // Until typing pauses, the answer in hand is for the text before.
  function speciesGroup(): SearchGroup {
    const answer = settled === typed ? speciesQuery : { ...speciesQuery, data: undefined, isError: false }
    return recordGroup('Species', answer, speciesResults)
  }

  function searchFurtherGroup(): SearchGroup {
    const searchAll = {
      id: 'search-all-species',
      title: `Search all species for “${typed}”`,
      detail: PAGES.findAPlant.label,
      icon: faMagnifyingGlass,
      choose: () => navigate(`${PAGES.findAPlant.to}?q=${encodeURIComponent(typed)}`),
    }
    return { label: null, isLoading: false, results: [searchAll] }
  }

  // Rooms is no page of its own, so PAGES, which the main menu shares, leaves it out:
  // it opens the first room in the house.
  function pageResults(): SearchResult[] {
    const [firstRoom] = inHouseOrder(spacesQuery.data ?? [])
    const pages = SEARCH_PAGES.map((page) => ({
      id: `page-${page.to}`,
      title: page.label,
      detail: 'Page',
      icon: page.icon,
      choose: () => navigate(page.to),
    }))
    const rooms = { id: 'page-rooms', title: 'Rooms', detail: 'Page', icon: faHouse, choose: () => goToRoom(firstRoom) }
    const [home, ...others] = pages
    const entries = firstRoom ? [home, rooms, ...others] : pages
    return entries.filter(({ title }) => matches(title))
  }

  // A plant needs a room. Only a loaded, empty list says there is none.
  const hasNoRooms = spacesQuery.data?.length === 0
  const openAction = { 'add-plant': () => openAddPlant(), 'add-space': openAddSpace }

  const groups: SearchGroup[] = [recordGroup('Plants', plantsQuery, plantResults)]
  if (needle) groups.push(recordGroup('Rooms', spacesQuery, roomResults))
  if (isSearchQuery(typed)) groups.push(speciesGroup())
  groups.push({ label: 'Go to', isLoading: false, results: pageResults() })
  groups.push({
    label: 'Actions',
    isLoading: false,
    results: SEARCH_ACTIONS.filter((action) => matches(action.label))
      .filter((action) => action.key !== 'add-plant' || !hasNoRooms)
      .map((action) => ({
        id: action.key,
        title: action.label,
        detail: 'Action',
        icon: action.icon,
        choose: openAction[action.key],
      })),
  })

  if (isSearchQuery(typed)) groups.push(searchFurtherGroup())

  return groups.filter((group) => group.isLoading || group.results.length > 0)
}
