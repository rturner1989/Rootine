import { faHouse, faListUl, faTableCellsLarge } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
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

function isOverdue(plant: Plant): boolean {
  return plant.water_status === 'overdue' || plant.feed_status === 'overdue'
}

function resolveView(urlView: string | null, storedView: string | null): 'list' | 'rooms' {
  if (urlView === 'list' || urlView === 'rooms') return urlView
  if (storedView === 'list') return 'list'
  return 'rooms'
}

export default function House() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { pathname } = useLocation()
  const urlView = searchParams.get('view')
  // The last choice lives in state, read from sessionStorage once per visit, so
  // the first render already shows it and a toggle re-renders. Reading storage
  // (or a module cache of it) in render goes stale: the compiler memoises the
  // read on `urlView` alone.
  const [storedView, setStoredView] = useState(() => sessionStorage.getItem(VIEW_STORAGE_KEY))
  const view = resolveView(urlView, storedView)
  const filteredSpaceId = searchParams.get('space_id') ? Number(searchParams.get('space_id')) : null
  const [dialogState, setDialogState] = useState<{ open: boolean; space: Space | null; key: number }>({
    open: false,
    space: null,
    key: 0,
  })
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

  // A bare /house gets the remembered choice written into its URL. The page
  // stays mounted through its exit animation and re-renders with the next
  // route's location, hence the pathname check: without it, leaving House
  // would add ?view=list to the page you land on.
  useEffect(() => {
    if (pathname !== '/house' || urlView || storedView !== 'list') return

    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        params.set('view', 'list')
        return params
      },
      { replace: true },
    )
  }, [pathname, urlView, storedView, setSearchParams])

  function setView(next: string): void {
    sessionStorage.setItem(VIEW_STORAGE_KEY, next)
    setStoredView(next)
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

  const searchPlaceholder = filteredSpace ? `Search ${formatSpaceName(filteredSpace.name)}…` : 'Search spaces…'

  useRegisterSearchScope({
    placeholder: searchPlaceholder,
    hasFilterToClear: Boolean(filteredSpace),
    onClearAll: clearSpaceFilter,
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
    setDialogState((prev) => ({ open: true, space, key: prev.key + 1 }))
  }

  function closeDialog(): void {
    setDialogState((prev) => ({ ...prev, open: false }))
  }

  const attentionVerb = overdueCount === 1 ? 'needs' : 'need'
  const meta =
    totalSpaces > 0
      ? [
          pluralize(totalPlants, 'plant'),
          pluralize(totalSpaces, 'space'),
          overdueCount > 0 && `${overdueCount} ${attentionVerb} attention`,
        ]
          .filter(Boolean)
          .join(' · ')
      : null

  const header = (
    <PageHeader
      eyebrow="Your greenhouse"
      meta={meta}
      actions={<SegmentedControl label="View as" labelHidden value={view} onChange={setView} options={VIEW_OPTIONS} />}
    >
      Browse your <em className="text-emerald">plants</em>
    </PageHeader>
  )

  if (isLoading) {
    return (
      <div className="flex flex-col flex-1 gap-7 px-6 py-6 overflow-x-hidden">
        {header}
        {view === 'list' ? (
          <Skeleton.Region label="Loading your house…">
            <Skeleton.Card className="overflow-hidden py-1">
              <RowSkeleton count={4} />
            </Skeleton.Card>
          </Skeleton.Region>
        ) : (
          <Skeleton.Region label="Loading your house…" className="grid grid-cols-3 gap-3.5">
            <RoomCardSkeleton count={6} />
          </Skeleton.Region>
        )}
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col flex-1 gap-7 px-6 py-6 overflow-x-hidden">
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
    <div className="flex flex-col flex-1 gap-7 px-6 py-6 overflow-x-hidden">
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
        key={`edit-${dialogState.key}`}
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
