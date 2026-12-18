import { faHouse, faListUl, faTableCellsLarge } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import SegmentedControl, { type SegmentedControlOption } from '../components/form/SegmentedControl'
import RowSkeleton from '../components/plants/RowSkeleton'
import AddSpaceDialog from '../components/spaces/AddSpaceDialog'
import ArchivedSpaces from '../components/spaces/ArchivedSpaces'
import DeleteSpaceDialog from '../components/spaces/DeleteSpaceDialog'
import FilterChip from '../components/spaces/FilterChip'
import ListView from '../components/spaces/ListView'
import QueryChip from '../components/spaces/QueryChip'
import RoomsView from '../components/spaces/RoomsView'
import RoomCardSkeleton from '../components/spaces/rooms/RoomCardSkeleton'
import SpaceFormDialog, { type SpaceFormPayload } from '../components/spaces/SpaceFormDialog'
import SpaceSearchResults from '../components/spaces/SpaceSearchResults'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import PageHeader from '../components/ui/PageHeader'
import Skeleton from '../components/ui/Skeleton'
import { usePlants } from '../hooks/usePlants'
import { useRegisterSearchScope } from '../hooks/useRegisterSearchScope'
import { useSearch } from '../hooks/useSearch'
import { useCreateSpace, useSpaces, useUpdateSpace } from '../hooks/useSpaces'
import { useWeather } from '../hooks/useWeather'
import type { Plant } from '../types/plant'
import type { Space } from '../types/space'
import { pluralize } from '../utils/pluralize'
import { formatSpaceName } from '../utils/spaceIcons'

const VIEW_OPTIONS: SegmentedControlOption[] = [
  { value: 'rooms', label: 'Rooms', icon: faTableCellsLarge },
  { value: 'list', label: 'List', icon: faListUl },
  { value: 'habitat', label: 'Habitat', icon: faHouse, disabled: true, phase: 'P3' },
]

const VIEW_STORAGE_KEY = 'house.view'

// Module-level cache so House doesn't hit sessionStorage on every render.
// Lazy-loaded on first read, kept in sync by writeStoredView.
let cachedStoredView: string | null = null
let cachedStoredViewLoaded = false

function isOverdue(plant: Plant): boolean {
  return plant.water_status === 'overdue' || plant.feed_status === 'overdue'
}

function readStoredView(): string | null {
  if (cachedStoredViewLoaded) return cachedStoredView
  cachedStoredViewLoaded = true
  if (typeof window === 'undefined') return null
  cachedStoredView = window.sessionStorage.getItem(VIEW_STORAGE_KEY)
  return cachedStoredView
}

function resolveView(urlView: string | null): 'list' | 'rooms' {
  if (urlView === 'list' || urlView === 'rooms') return urlView
  if (readStoredView() === 'list') return 'list'
  return 'rooms'
}

function writeStoredView(value: string): void {
  cachedStoredView = value
  cachedStoredViewLoaded = true
  if (typeof window === 'undefined') return
  window.sessionStorage.setItem(VIEW_STORAGE_KEY, value)
}

export default function House() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlView = searchParams.get('view')
  const view = resolveView(urlView)
  const filteredSpaceId = searchParams.get('space_id') ? Number(searchParams.get('space_id')) : null
  const [dialogState, setDialogState] = useState<{ open: boolean; space: Space | null }>({ open: false, space: null })
  const [addState, setAddState] = useState({ open: false, key: 0 })
  const [deleteState, setDeleteState] = useState<{ open: boolean; space: Space | null; key: number }>({
    open: false,
    space: null,
    key: 0,
  })
  const { data: spaces, isLoading: spacesLoading, error: spacesError, refetch: refetchSpaces } = useSpaces()
  const { data: plants, isLoading: plantsLoading, error: plantsError, refetch: refetchPlants } = usePlants()
  const { today: weatherToday } = useWeather()
  const createSpace = useCreateSpace()
  const updateSpace = useUpdateSpace()
  const restoredSpaceIdRef = useRef<number | null>(null)

  // Restoring removes the row that held focus, so focus follows the space to
  // its card once the refetched list renders it.
  useEffect(() => {
    const restoredSpaceId = restoredSpaceIdRef.current
    if (!restoredSpaceId || !spaces?.some((space) => space.id === restoredSpaceId)) return

    restoredSpaceIdRef.current = null
    document.getElementById(`space-${restoredSpaceId}`)?.focus()
  }, [spaces])

  const isLoading = spacesLoading || plantsLoading
  const error = spacesError || plantsError

  const totalSpaces = spaces?.length ?? 0
  const totalPlants = plants?.length ?? 0
  const overdueCount = (plants ?? []).reduce((acc, plant) => acc + (isOverdue(plant) ? 1 : 0), 0)
  const existingNames = new Set(spaces?.map((space) => space.name) ?? [])

  const filteredSpace = filteredSpaceId ? spaces?.find((space) => space.id === filteredSpaceId) : null
  const { query: searchQuery, setQuery: setSearchQuery } = useSearch()

  function setView(next: string): void {
    writeStoredView(next)
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        if (next === 'rooms') {
          params.delete('view')
          params.delete('space_id')
        } else {
          params.set('view', next)
        }
        return params
      },
      { replace: true },
    )
  }

  const clearSpaceFilter = () => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        params.delete('space_id')
        return params
      },
      { replace: true },
    )
  }

  const onSelectResult = (space: Space) => {
    writeStoredView('list')
    setSearchParams({ view: 'list', space_id: String(space.id) })
  }

  const renderResults = ({ query }: { query: string }) => <SpaceSearchResults query={query} onSelect={onSelectResult} />

  const searchPlaceholder = filteredSpace ? `Search ${formatSpaceName(filteredSpace.name)}…` : 'Search spaces…'

  useRegisterSearchScope({
    placeholder: searchPlaceholder,
    hasFilterToClear: Boolean(filteredSpace),
    onClearAll: clearSpaceFilter,
    renderResults,
  })

  async function handleAddSpace(payload: SpaceFormPayload): Promise<Space> {
    return createSpace.mutateAsync(payload)
  }

  async function handleEditSpace(id: number, payload: SpaceFormPayload): Promise<void> {
    await updateSpace.mutateAsync({ id, ...payload })
  }

  function requestDeleteSpace(space: Space): void {
    setDeleteState((prev) => ({ open: true, space, key: prev.key + 1 }))
  }

  function handleSpaceDeleted(space: Space): void {
    if (filteredSpaceId === space.id) clearSpaceFilter()
  }

  function closeDeleteDialog(): void {
    setDeleteState((prev) => ({ ...prev, open: false }))
  }

  function openAddDialog(): void {
    setAddState((prev) => ({ open: true, key: prev.key + 1 }))
  }

  function closeAddDialog(): void {
    setAddState((prev) => ({ ...prev, open: false }))
  }

  function openEditDialog(space: Space): void {
    setDialogState({ open: true, space })
  }

  function closeDialog(): void {
    setDialogState((prev) => ({ ...prev, open: false }))
  }

  const meta =
    totalSpaces > 0
      ? [
          pluralize(totalPlants, 'plant'),
          pluralize(totalSpaces, 'space'),
          overdueCount > 0 && `${overdueCount} ${overdueCount === 1 ? 'needs' : 'need'} attention`,
        ]
          .filter(Boolean)
          .join(' · ')
      : null

  const header = (
    <PageHeader
      eyebrow="Your greenhouse"
      meta={meta}
      compactMobile
      actions={<SegmentedControl label="View as" labelHidden value={view} onChange={setView} options={VIEW_OPTIONS} />}
    >
      Browse your <em className="text-emerald">plants</em>
    </PageHeader>
  )

  if (isLoading) {
    return (
      <div className="flex flex-col flex-1 gap-5 lg:gap-7 px-3 lg:px-6 py-4 lg:py-6 overflow-x-hidden">
        {header}
        {view === 'list' ? (
          <Skeleton.Region label="Loading your house…">
            <Skeleton.Card className="overflow-hidden py-1">
              <RowSkeleton count={4} />
            </Skeleton.Card>
          </Skeleton.Region>
        ) : (
          <Skeleton.Region label="Loading your house…" className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
            <RoomCardSkeleton count={6} />
          </Skeleton.Region>
        )}
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col flex-1 gap-5 lg:gap-7 px-3 lg:px-6 py-4 lg:py-6 overflow-x-hidden">
        {header}
        <ErrorState
          scheme="500"
          headingLevel="h2"
          title={
            <>
              Something <em>wobbled</em> on our end
            </>
          }
          description="We couldn't fetch your spaces and plants. Try again, or head back to Today."
          actions={[
            <Action
              key="retry"
              type="button"
              variant="primary"
              onClick={() => {
                refetchSpaces()
                refetchPlants()
              }}
            >
              Try again
            </Action>,
            <Action key="today" variant="secondary" to="/">
              Back to Today
            </Action>,
          ]}
        />
      </div>
    )
  }

  const hasFilterChips = filteredSpace || searchQuery.trim()

  return (
    <div className="flex flex-col flex-1 gap-5 lg:gap-7 px-3 lg:px-6 py-4 lg:py-6 overflow-x-hidden">
      {header}

      {hasFilterChips && (
        <div className="flex flex-wrap items-center gap-3">
          {filteredSpace && <FilterChip space={filteredSpace} onClear={clearSpaceFilter} />}
          {searchQuery.trim() && <QueryChip query={searchQuery} onClear={() => setSearchQuery('')} />}
        </div>
      )}

      {view === 'rooms' && (
        <RoomsView
          spaces={spaces ?? []}
          plants={plants ?? []}
          weatherToday={weatherToday}
          onAddSpace={openAddDialog}
          onEditSpace={openEditDialog}
          onDeleteSpace={requestDeleteSpace}
          focusSpaceId={filteredSpaceId}
        />
      )}

      {view === 'list' && (
        <ListView
          spaces={spaces ?? []}
          plants={plants ?? []}
          weatherToday={weatherToday}
          filteredSpaceId={filteredSpaceId}
          onAddSpace={openAddDialog}
          onEditSpace={openEditDialog}
          onDeleteSpace={requestDeleteSpace}
        />
      )}

      <ArchivedSpaces
        onRestored={(space) => {
          restoredSpaceIdRef.current = space.id
        }}
      />

      <AddSpaceDialog
        key={`add-${addState.key}`}
        open={addState.open}
        onClose={closeAddDialog}
        onAdd={handleAddSpace}
        existingNames={existingNames}
      />

      <SpaceFormDialog
        key={dialogState.space?.id ?? 'new'}
        open={dialogState.open}
        onClose={closeDialog}
        onEdit={handleEditSpace}
        space={dialogState.space}
        existingNames={existingNames}
      />

      <DeleteSpaceDialog
        key={`delete-${deleteState.key}`}
        space={deleteState.space}
        open={deleteState.open}
        onClose={closeDeleteDialog}
        onDeleted={handleSpaceDeleted}
      />
    </div>
  )
}
