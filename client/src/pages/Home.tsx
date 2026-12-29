import { AnimatePresence, useIsPresent } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import House, { preloadStage } from '../components/House'
import Headline from '../components/home/Headline'
import HomeSkeleton from '../components/home/HomeSkeleton'
import Milestones from '../components/home/Milestones'
import NextFewDays from '../components/home/NextFewDays'
import SimpleView from '../components/home/SimpleView'
import DetailsColumn from '../components/house/DetailsColumn'
import PlantList from '../components/house/PlantList'
import QuickLook from '../components/house/QuickLook'
import DeleteSpaceDialog from '../components/spaces/DeleteSpaceDialog'
import SpaceFormDialog from '../components/spaces/SpaceFormDialog'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import { useToast } from '../context/ToastContext'
import { ValidationError } from '../errors/ValidationError'
import { useAchievements } from '../hooks/useAchievements'
import { useDialogTarget } from '../hooks/useDialogTarget'
import { useHouseView } from '../hooks/useHouseView'
import { usePlants } from '../hooks/usePlants'
import { useRoomChanges } from '../hooks/useRoomChanges'
import { useArchiveSpace, useSpaces, useUpdateSpace } from '../hooks/useSpaces'
import { useToday } from '../hooks/useToday'
import type { Plant } from '../types/plant'
import type { Space } from '../types/space'
import { attempt } from '../utils/attempt'
import { isFocusWaitingIn } from '../utils/focus'
import { PAGE_HEADING_ID } from '../utils/home/headings'
import { pickedMilestone } from '../utils/home/milestones'
import { nextFewDays } from '../utils/home/nextFewDays'
import { homeRooms } from '../utils/home/rooms'
import { houseRooms } from '../utils/house/rooms'
import { listContent } from '../utils/house/view'
import { formatSpaceName } from '../utils/spaceIcons'

type SpaceDialog = { kind: 'edit-space' | 'delete-space'; space: Space }

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()
  const milestones = useAchievements()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const [hasHouseFailed, setHasHouseFailed] = useState(false)
  const cardsRef = useRef<HTMLElement>(null)
  const [cardsWidth, setCardsWidth] = useState(0)
  const toast = useToast()
  const updateSpace = useUpdateSpace()
  const archiveSpace = useArchiveSpace()
  const spaceDialog = useDialogTarget<SpaceDialog>()
  const dialogSpace = spaceDialog.dialog?.space ?? null
  // The medal picked on the Milestones card, and how many times one was
  // chosen: the house dots that medal's pot, and pulses the dot on a choice.
  const [medalPick, setMedalPick] = useState<{ id: number | null; count: number }>({ id: null, count: 0 })
  const milestoneProps = {
    pickedId: medalPick.id,
    onPick: (achievementId: number) => setMedalPick((previous) => ({ id: achievementId, count: previous.count + 1 })),
  }

  // Only while the very first attempt is on its way. A failed one, its retry, or
  // one paused offline must not keep someone from their plants.
  const waitForMilestones = milestones.isLoading && !milestones.isFetched && milestones.failureCount === 0

  // Once open, Home stays open. A request paused offline starts when the
  // connection returns, and waiting for it then would close an open dialog.
  const [hasOpened, setHasOpened] = useState(false)
  const isReady = Boolean(plants && spaces) && (hasOpened || !waitForMilestones)
  if (isReady && !hasOpened) setHasOpened(true)

  // Until the house becomes Home only the address asks for it, and
  // any failure to draw it shows the Simple view instead, with no notice yet.
  const rooms = plants && spaces && isReady ? homeRooms(spaces, plants) : null
  // A Home sliding out still reads the next page's address, which has no view,
  // so it keeps the view it had rather than swapping to the list mid-exit.
  const isPresent = useIsPresent()
  const [wantsHouse, setWantsHouse] = useState(searchParams.get('view') === 'house')
  const asksForHouse = searchParams.get('view') === 'house'
  if (isPresent && asksForHouse !== wantsHouse) setWantsHouse(asksForHouse)
  const isHouse = wantsHouse && !hasHouseFailed && Boolean(rooms?.length)
  const [hasHouseDrawn, setHasHouseDrawn] = useState(false)
  if (!isHouse && hasHouseDrawn) setHasHouseDrawn(false)
  const today = useToday()
  const days = plants ? nextFewDays(plants, today) : []
  const baseRooms = plants && spaces ? houseRooms(spaces, plants) : []
  const houseView = useHouseView({
    isReady: isHouse && hasHouseDrawn,
    isPresent,
    plants: plants ?? [],
    rooms: baseRooms,
    days,
  })
  // The plant forward stays drawn in its room until the stage has brought it
  // home, even once the address no longer asks for it.
  const [keptPlantId, setKeptPlantId] = useState<number | null>(null)
  const wantedPlantId = houseView.wantedPlantId
  if (isHouse && wantedPlantId !== null && wantedPlantId !== keptPlantId) setKeptPlantId(wantedPlantId)
  if (!isHouse && keptPlantId !== null) setKeptPlantId(null)

  // A plant drawn only for its visit leaves once home, taking its button: if
  // focus is on it, it goes to the heading first.
  function bringHeroHome() {
    const isLeaving =
      keptPlantId !== null && !baseRooms.some((room) => room.plants.some(({ id }) => id === keptPlantId))
    if (isLeaving && document.activeElement?.closest(`[data-plant-button="${keptPlantId}"]`))
      document.getElementById(PAGE_HEADING_ID)?.focus()
    setKeptPlantId(wantedPlantId)
  }
  const isViewOpen = houseView.view.kind !== 'house'

  useLayoutEffect(() => {
    const cards = cardsRef.current
    if (!isHouse || !cards) return

    const observer = new ResizeObserver(() => setCardsWidth(cards.offsetWidth))
    observer.observe(cards)
    setCardsWidth(cards.offsetWidth)
    return () => observer.disconnect()
  }, [isHouse])

  useEffect(() => {
    if (wantsHouse) preloadStage()
  }, [wantsHouse])

  // Archiving or deleting the last room from the house swaps it for the empty
  // Simple view, which takes the focused control with the house; the house's
  // own rule never runs, so Home sends focus to the new heading.
  useRoomChanges(rooms?.map((room) => room.space.id) ?? [], ({ removed }) => {
    if (!wantsHouse || removed.length === 0 || rooms?.length !== 0) return

    if (isFocusWaitingIn()) document.getElementById(PAGE_HEADING_ID)?.focus()
  })

  // The skip link changes only the query string, which the layout's focus move
  // ignores, so Home puts focus on its heading itself.
  useEffect(() => {
    const state = location.state as { focusHeading?: boolean } | null
    if (state?.focusHeading) document.getElementById(PAGE_HEADING_ID)?.focus()
  }, [location.state])

  // Awaited, not mutate's callbacks: those run only for the latest call, so
  // archiving a second room would drop what the server said about the first.
  // The house lists no archived spaces, so its toast doesn't point at them;
  // Restore is on the Simple view until the room level brings them here.
  async function archive(space: Space): Promise<void> {
    const displayName = formatSpaceName(space.name)
    const failure = await attempt(() => archiveSpace.mutateAsync(space.id))
    if (failure) {
      const refusal = failure.error instanceof ValidationError ? failure.error.message : null
      toast.error(refusal ?? `Couldn't archive ${displayName}`)
      return
    }
    if (isHouse) {
      toast.success(`${displayName} archived`, { meta: 'Its history is kept.' })
      return
    }
    toast.success(`${displayName} archived`, {
      meta: 'Its history is kept. Restore it from Archived spaces, under the rooms.',
    })
  }

  const spaceActions = {
    onEditSpace: (space: Space) => spaceDialog.open({ kind: 'edit-space', space }),
    onArchiveSpace: archive,
    onDeleteSpace: (space: Space) => spaceDialog.open({ kind: 'delete-space', space }),
  }

  function renderHouse(ready: {
    rooms: NonNullable<typeof rooms>
    plants: NonNullable<typeof plants>
    spaces: NonNullable<typeof spaces>
  }) {
    const shownRooms = houseRooms(ready.spaces, ready.plants, keptPlantId)
    const drawnPlants = new Map(
      shownRooms.flatMap((room) => room.plants.map(({ id, plant }) => [id, plant.nickname] as const)),
    )
    const pickedPlantId = pickedMilestone(milestones.data ?? [], medalPick.id)?.plant_id ?? null
    const dotPlantId = pickedPlantId !== null && drawnPlants.has(pickedPlantId) ? pickedPlantId : null

    return (
      <>
        <div
          inert={isViewOpen}
          className={`transition-opacity duration-standard ease-enter ${isViewOpen ? 'opacity-0' : ''}`}
        >
          <Headline rooms={ready.rooms} hasAddSpace={false} />
        </div>
        <div className="relative flex-1 min-h-0">
          <div
            inert={isViewOpen}
            className={`absolute inset-y-0 left-0 z-10 flex transition-opacity duration-standard ease-enter ${isViewOpen ? 'opacity-0' : ''}`}
          >
            <aside ref={cardsRef} aria-label="This week and milestones" className="home-column !max-h-full !static">
              <NextFewDays
                plants={ready.plants}
                onOpen={(plantId) => houseView.openView({ kind: 'plant', plantId })}
                onMore={(row) => houseView.openView({ kind: 'list', list: { kind: 'day', row } })}
              />
              <Milestones hasPlants={ready.plants.length > 0} drawnPlants={drawnPlants} {...milestoneProps} />
            </aside>
          </div>
          <House
            rooms={shownRooms}
            dotPlantId={dotPlantId}
            dotPulse={medalPick.count}
            clearLeft={cardsWidth}
            onFailed={() => setHasHouseFailed(true)}
            {...spaceActions}
            view={houseView.view}
            onOpenView={houseView.openView}
            onCloseView={houseView.closeView}
            onFirstFrame={() => setHasHouseDrawn(true)}
            onHeroHome={bringHeroHome}
          />
          <AnimatePresence>{renderDetails(ready.plants)}</AnimatePresence>
        </div>
      </>
    )
  }

  function renderDetails(allPlants: Plant[]) {
    const shown = houseView.view
    if (shown.kind === 'plant') {
      const plant = allPlants.find(({ id }) => id === shown.plantId)
      if (!plant) return null

      return (
        <DetailsColumn key={`plant-${plant.id}`} label={plant.nickname} onClose={houseView.closeView}>
          <QuickLook plant={plant} />
        </DetailsColumn>
      )
    }
    if (shown.kind !== 'list') return null

    const content = listContent(shown.list, allPlants, baseRooms, days)
    if (!content) return null

    return (
      <DetailsColumn key="list" label={content.title} onClose={houseView.closeView}>
        <PlantList
          {...content}
          focusPlantId={houseView.returnPlantId}
          onOpen={(plantId) => houseView.openView({ kind: 'plant', plantId })}
        />
      </DetailsColumn>
    )
  }

  // Data first, so a refresh that fails keeps what is on screen.
  function renderBody() {
    if (plants && spaces && rooms) {
      if (isHouse) return renderHouse({ rooms, plants, spaces })

      return (
        <>
          {rooms.length > 0 && <Headline rooms={rooms} />}
          <div className="flex items-start gap-7">
            <div className="flex-1 min-w-0">
              <SimpleView rooms={rooms} {...spaceActions} />
            </div>
            <aside aria-label="This week and milestones" className="home-column">
              <NextFewDays plants={plants} />
              <Milestones hasPlants={plants.length > 0} {...milestoneProps} />
            </aside>
          </div>
        </>
      )
    }

    // Not isLoading: a first load paused offline is pending without fetching.
    if (plantsPending || spacesPending || (plants && spaces)) return <HomeSkeleton />

    return (
      <ErrorState
        scheme="500"
        title={
          <>
            The house would not <em>open</em>
          </>
        }
        description="We could not load your rooms and plants. Nothing is lost. Try again in a moment."
        actions={
          <Action
            variant="flat-primary"
            onClick={() => {
              refetchPlants()
              refetchSpaces()
            }}
          >
            Try again
          </Action>
        }
      />
    )
  }

  return (
    <div className={`flex flex-col flex-1 gap-6 p-6 ${isHouse ? 'min-h-0' : ''}`}>
      {renderBody()}
      <SpaceFormDialog
        key={`edit-space-${spaceDialog.dialog?.key}`}
        open={spaceDialog.dialog?.kind === 'edit-space' && spaceDialog.dialog.isOpen}
        onClose={spaceDialog.close}
        onEdit={async (id, payload) => {
          await updateSpace.mutateAsync({ id, ...payload })
        }}
        space={dialogSpace}
        existingNames={new Set(spaces?.map((space) => space.name))}
      />
      <DeleteSpaceDialog
        key={`delete-space-${spaceDialog.dialog?.key}`}
        space={dialogSpace}
        open={spaceDialog.dialog?.kind === 'delete-space' && spaceDialog.dialog.isOpen}
        onClose={spaceDialog.close}
      />
    </div>
  )
}
